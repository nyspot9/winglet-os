import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const reply = (data: unknown, status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const uuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const kinds = ["multiple_choice","true_false","short_answer","descriptive","scenario"];
const states = ["unverified","verified","conflict","outdated"];
const str = (v: unknown) => typeof v === "string" ? v.trim() : "";
function errorReply(error: unknown) {
 const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
 if (code === "23505") return reply({error:"같은 상위 분류에 동일한 카테고리가 있습니다."},409);
 if (code === "23503" || code === "23514") return reply({error:"카테고리 또는 입력 값을 확인해 주세요."},400);
 if (code === "42P01") return reply({error:"문제은행 데이터베이스 초기 설정이 필요합니다."},503);
 return reply({error:"문제은행 처리에 실패했습니다."},500);
}
export async function GET(request: Request) {
 if (!knowledgeAllowed(await getUser())) return reply({error:"접근 권한이 없습니다."},403);
 const p = new URL(request.url).searchParams;
 const category = p.get("category") || null, kind=p.get("kind") || "", verification=p.get("verification") || "", query=(p.get("q")||"").trim();
 const page = Number(p.get("page") || "1");
 if ((category && !uuid(category)) || (kind && !kinds.includes(kind)) || (verification && !states.includes(verification)) || query.length>200 || !Number.isSafeInteger(page) || page<1 || page>100000) return reply({error:"필터를 확인해 주세요."},400);
 try {
  const sql=knowledgeDb();
  const categories=await sql`WITH RECURSIVE tree AS (
   SELECT id,parent_id,name,name::text AS path FROM public.winglet_question_categories WHERE parent_id IS NULL
   UNION ALL SELECT c.id,c.parent_id,c.name,t.path || ' / ' || c.name FROM public.winglet_question_categories c JOIN tree t ON c.parent_id=t.id
  ) SELECT id::text,parent_id::text,name,path FROM tree ORDER BY path`;
  const rows=await sql`WITH RECURSIVE descendants AS (
   SELECT id FROM public.winglet_question_categories WHERE id=${category}::uuid
   UNION ALL SELECT c.id FROM public.winglet_question_categories c JOIN descendants d ON c.parent_id=d.id
  )
  SELECT id::text,category_id::text,kind,prompt,choices,correct_index,answer,explanation,tags,source,source_revision,verification,updated_at
  FROM public.winglet_questions
  WHERE (${category}::uuid IS NULL OR category_id IN (SELECT id FROM descendants))
   AND (${kind}='' OR kind=${kind}) AND (${verification}='' OR verification=${verification})
   AND (${query}='' OR strpos(lower(concat_ws(' ',prompt,answer,choices::text,explanation,array_to_string(tags,' '),source)),lower(${query}))>0)
  ORDER BY updated_at DESC,id LIMIT 51 OFFSET ${(page-1)*50}`;
  return reply({categories,questions:rows.slice(0,50),hasMore:rows.length>50});
 } catch(e) { return errorReply(e); }
}
export async function POST(request: Request) {
 if (!knowledgeAllowed(await getUser())) return reply({error:"접근 권한이 없습니다."},403);
 if (request.headers.get("origin")!==new URL(request.url).origin) return reply({error:"WINGLET 화면에서 다시 시도해 주세요."},403);
 try {
  const raw = await request.text();
  if(raw.length>100000) return reply({error:"입력 내용이 너무 깁니다."},413);
  let b: Record<string,unknown>;
  try { const v=JSON.parse(raw); if(!v || typeof v!=="object" || Array.isArray(v)) throw Error(); b=v; } catch {return reply({error:"입력 형식을 확인해 주세요."},400);}
  const sql=knowledgeDb();
  if (b.action==="category_add" || b.action==="category_rename") {
   const name=str(b.name);
   if(!name || name.length>100 || name.includes("/")) return reply({error:"카테고리 이름은 1~100자이며 /를 포함할 수 없습니다."},400);
   if(b.action==="category_rename") {
    if(!uuid(b.id)) return reply({error:"카테고리를 선택해 주세요."},400);
    const rows=await sql`UPDATE public.winglet_question_categories SET name=${name} WHERE id=${b.id}::uuid RETURNING id::text`;
    return rows.length?reply({id:rows[0].id}):reply({error:"카테고리를 찾지 못했습니다."},404);
   }
   const parent=b.parent_id===null || b.parent_id==="" || b.parent_id===undefined ? null:b.parent_id;
   if(parent!==null&&!uuid(parent)) return reply({error:"상위 카테고리를 확인해 주세요."},400);
   const rows=await sql`INSERT INTO public.winglet_question_categories(name,parent_id) VALUES (${name},${parent}::uuid) RETURNING id::text`;
   return reply({id:rows[0].id},201);
  }
  if(b.action!=="question_save") return reply({error:"지원하지 않는 작업입니다."},400);
  const id=b.id||null, category=b.category_id, kind=str(b.kind), prompt=str(b.prompt), explanation=str(b.explanation), source=str(b.source), revision=str(b.source_revision), verification=str(b.verification)||"unverified";
  const choiceKind=kind==="multiple_choice" || kind==="true_false";
  const choices=kind==="true_false"?["True","False"]:choiceKind&&Array.isArray(b.choices)?b.choices.map(str):[];
  const index=choiceKind?b.correct_index:null, answer=choiceKind?"":str(b.answer);
  const tags=Array.isArray(b.tags)?[...new Set(b.tags.map(str).filter(Boolean))]:[];
  if ((id!==null&&!uuid(id))||!uuid(category)||!kinds.includes(kind)||!states.includes(verification)||!prompt||prompt.length>12000||explanation.length>16000||source.length>2000||revision.length>200||tags.length>30||tags.some(t=>t.length>80)|| (verification==="verified"&&!source) ||
   (choiceKind&&(choices.length<2||choices.length>10||choices.some(c=>!c||c.length>2000)||new Set(choices).size!==choices.length||typeof index!=="number"||!Number.isInteger(index)||index<0||index>=choices.length))||
   (!choiceKind&&(!answer||answer.length>16000))) return reply({error:"문제, 정답, 분류 및 검증 출처를 확인해 주세요."},400);
  if(id) {
   const rows=await sql`UPDATE public.winglet_questions SET category_id=${category}::uuid,kind=${kind},prompt=${prompt},choices=${JSON.stringify(choices)}::jsonb,correct_index=${index as number|null},answer=${answer},explanation=${explanation},tags=ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(tags)}::jsonb)),source=${source},source_revision=${revision},verification=${verification},updated_at=now() WHERE id=${id}::uuid RETURNING id::text`;
   return rows.length?reply({id:rows[0].id}):reply({error:"문제를 찾지 못했습니다."},404);
  }
  const rows=await sql`INSERT INTO public.winglet_questions(category_id,kind,prompt,choices,correct_index,answer,explanation,tags,source,source_revision,verification) VALUES (${category}::uuid,${kind},${prompt},${JSON.stringify(choices)}::jsonb,${index as number|null},${answer},${explanation},ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(tags)}::jsonb)),${source},${revision},${verification}) RETURNING id::text`;
  return reply({id:rows[0].id},201);
 } catch(e) {return errorReply(e);}
}
