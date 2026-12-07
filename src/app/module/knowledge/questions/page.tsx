import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser, isAuthConfigured } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";
import s from "../knowledge.module.css";
import q from "./questions.module.css";

export const dynamic = "force-dynamic";
const path = "/module/knowledge/questions";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const validId = (value: string) => uuid.test(value);
async function owner() {
  if (!isAuthConfigured()) redirect("/sign-in");
  const user = await getUser();
  if (!user) redirect("/sign-in");
  if (!knowledgeAllowed(user)) notFound();
  const identity = user as { id?: unknown; email?: unknown };
  if (typeof identity.id === "string" && identity.id) return "id:" + identity.id;
  if (typeof identity.email === "string" && identity.email) return "email:" + identity.email.toLowerCase();
  notFound();
}
function boardUrl(id: string) { return path + "?board=" + encodeURIComponent(id); }
async function createBoard(form: FormData) {
  "use server";
  const who = await owner(), title = field(form,"title");
  if (!title || title.length > 120) return;
  const sql = knowledgeDb();
  const rows = await sql`INSERT INTO public.winglet_question_boards(owner_id,title) VALUES(${who},${title}) RETURNING id::text AS id`;
  revalidatePath(path);
  redirect(boardUrl(String(rows[0].id)));
}
async function editBoard(form: FormData) {
  "use server";
  const who = await owner(), id = field(form,"board"), title = field(form,"title");
  if (!validId(id) || !title || title.length > 120) return;
  const sql = knowledgeDb();
  await sql`UPDATE public.winglet_question_boards SET title=${title} WHERE id=${id}::uuid AND owner_id=${who} AND archived_at IS NULL`;
  revalidatePath(path);
}
async function archiveBoard(form: FormData) {
  "use server";
  const who = await owner(), id = field(form,"board");
  if (!validId(id)) return;
  const sql = knowledgeDb();
  await sql`UPDATE public.winglet_question_boards SET archived_at=now() WHERE id=${id}::uuid AND owner_id=${who} AND archived_at IS NULL`;
  revalidatePath(path);
  redirect(path);
}
async function addQuestions(form: FormData) {
  "use server";
  const who = await owner(), id = field(form,"board");
  const lines = field(form,"questions").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!validId(id) || !lines.length || lines.length > 100 || lines.some(line=>line.length>1000)) return;
  const sql = knowledgeDb();
  await sql`INSERT INTO public.winglet_questions(board_id,owner_id,question)
    SELECT b.id,b.owner_id,v.question FROM public.winglet_question_boards b
    CROSS JOIN jsonb_array_elements_text(${JSON.stringify(lines)}::jsonb) AS v(question)
    WHERE b.id=${id}::uuid AND b.owner_id=${who} AND b.archived_at IS NULL`;
  revalidatePath(path);
}
async function updateQuestion(form: FormData) {
  "use server";
  const who = await owner(), id = field(form,"id"), board = field(form,"board"), status = field(form,"status");
  if (!validId(id) || !validId(board) || !["todo","review","done"].includes(status)) return;
  const sql = knowledgeDb();
  await sql`UPDATE public.winglet_questions q SET status=${status}
    FROM public.winglet_question_boards b WHERE q.id=${id}::uuid AND q.board_id=${board}::uuid
    AND q.owner_id=${who} AND q.archived_at IS NULL AND b.id=q.board_id AND b.owner_id=q.owner_id AND b.archived_at IS NULL`;
  revalidatePath(path);
}
async function editQuestion(form: FormData) {
  "use server";
  const who = await owner(), id = field(form,"id"), board = field(form,"board"), question = field(form,"question");
  if (!validId(id) || !validId(board) || !question || question.length>1000) return;
  const sql = knowledgeDb();
  await sql`UPDATE public.winglet_questions q SET question=${question},status='todo'
    FROM public.winglet_question_boards b WHERE q.id=${id}::uuid AND q.board_id=${board}::uuid
    AND q.owner_id=${who} AND q.archived_at IS NULL AND b.id=q.board_id AND b.owner_id=q.owner_id AND b.archived_at IS NULL`;
  revalidatePath(path);
}
async function archiveQuestion(form: FormData) {
  "use server";
  const who = await owner(), id = field(form,"id"), board = field(form,"board");
  if (!validId(id) || !validId(board)) return;
  const sql = knowledgeDb();
  await sql`UPDATE public.winglet_questions q SET archived_at=now()
    FROM public.winglet_question_boards b WHERE q.id=${id}::uuid AND q.board_id=${board}::uuid
    AND q.owner_id=${who} AND q.archived_at IS NULL AND b.id=q.board_id AND b.owner_id=q.owner_id AND b.archived_at IS NULL`;
  revalidatePath(path);
}
export default async function Page({searchParams}:{searchParams:Promise<{board?:string}>}) {
  const who = await owner(), {board} = await searchParams;
  const sql = knowledgeDb();
  const boards = (await sql`SELECT b.id::text AS id,b.title,
    count(q.id)::int AS total,count(q.id) FILTER (WHERE q.status='done')::int AS done
    FROM public.winglet_question_boards b LEFT JOIN public.winglet_questions q
    ON q.board_id=b.id AND q.owner_id=b.owner_id AND q.archived_at IS NULL
    WHERE b.owner_id=${who} AND b.archived_at IS NULL GROUP BY b.id ORDER BY b.created_at DESC`)
    .map(r=>({id:String(r.id),title:String(r.title),total:Number(r.total),done:Number(r.done)}));
  const active = boards.find(b=>b.id===board) ?? boards[0];
  const questions = active ? (await sql`SELECT id::text AS id,question,status FROM public.winglet_questions
    WHERE board_id=${active.id}::uuid AND owner_id=${who} AND archived_at IS NULL ORDER BY created_at,id`)
    .map(r=>({id:String(r.id),question:String(r.question),status:String(r.status)})) : [];
  const done = questions.filter(r=>r.status==="done").length;
  const review = questions.filter(r=>r.status==="review").length;
  return <main className={s.main}>
    <header className={s.top}><Link href="/" className={s.brand}>WINGLET <small>/ OS</small></Link><h1>항공 지식</h1><Link href="/">홈</Link></header>
    <nav className={q.tabs} aria-label="항공 지식 메뉴"><Link href="/module/knowledge">Documents</Link><Link href={path} aria-current="page">Questions</Link></nav>
    <div className={q.layout}>
      <aside className={q.side}>
        <h2>질문 목록 <small>{boards.length}</small></h2>
        <form action={createBoard} className={q.addBoard}><input name="title" aria-label="새 목록 이름" placeholder="새 주제 (예: PCPT DAY 1)" required maxLength={120}/><button className={s.primary}>+ 추가</button></form>
        <div className={q.boards}>{boards.map(b=><Link key={b.id} href={boardUrl(b.id)} aria-current={active?.id===b.id?"page":undefined}><span>{b.title}</span><small>{b.done}/{b.total}</small></Link>)}</div>
      </aside>
      <section className={q.content}>
        {!active ? <><h2>첫 번째 질문 목록을 만들어 보세요.</h2><p>주제를 정하고 질문을 한 줄씩 추가하면 학습 진도를 관리할 수 있습니다.</p></> :
        <>
          <div className={q.heading}><h2>{active.title}</h2><details><summary>목록 관리</summary>
            <form action={editBoard}><input type="hidden" name="board" value={active.id}/><input name="title" defaultValue={active.title} required maxLength={120} aria-label="목록 이름"/><button>이름 변경</button></form>
            <form action={archiveBoard}><input type="hidden" name="board" value={active.id}/><button className={q.danger}>목록 보관 (숨기기)</button></form>
          </details></div>
          <div className={q.progress}><strong>{done}/{questions.length} 완료</strong><span>복습 필요 {review} · 미학습 {questions.length-done-review}</span><progress aria-label="학습 완료 비율" value={done} max={questions.length||1}/></div>
          <form action={addQuestions} className={q.addQuestions}><input type="hidden" name="board" value={active.id}/><textarea name="questions" rows={3} maxLength={100000} required aria-label="추가할 질문" placeholder="질문을 입력하세요. 여러 질문은 한 줄에 하나씩 붙여넣기."/><button className={s.primary}>+ 질문 추가</button><small>최대 100개씩 · 한 질문 1,000자 이하</small></form>
          <div className={q.list}>{questions.map(item=><article key={item.id} className={q.question}>
            <form action={updateQuestion} className={q.check}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="board" value={active.id}/><button type="submit" name="status" value={item.status==="done"?"todo":"done"} aria-label={item.status==="done"?"학습 완료 취소":"학습 완료"} aria-pressed={item.status==="done"}>{item.status==="done"?"✓":"○"}</button></form>
            <div className={q.body}><div className={item.status==="done"?q.done:""}>{item.question}</div>
              <form action={updateQuestion} className={q.states}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="board" value={active.id}/>{[["todo","미학습"],["review","복습 필요"],["done","완료"]].map(([value,label])=><button key={value} name="status" value={value} aria-pressed={item.status===value}>{label}</button>)}</form>
            </div>
            <details><summary>편집</summary><form action={editQuestion}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="board" value={active.id}/><textarea name="question" defaultValue={item.question} required maxLength={1000} aria-label="질문 수정"/><button>저장</button></form><form action={archiveQuestion}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="board" value={active.id}/><button className={q.danger}>질문 보관</button></form></details>
          </article>)}</div>
          {!questions.length&&<p>아직 질문이 없습니다.</p>}
        </>}
      </section>
    </div>
  </main>;
}
