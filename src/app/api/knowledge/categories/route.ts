import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";

export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function categoryName(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function validCategory(value: string) {
  return value.length > 0 && value.length <= 100 && value !== "All" && !/[\u0000-\u001f\u007f]/.test(value);
}

export async function GET(request: Request) {
  if (!knowledgeAllowed(await getUser())) return reply({ error: "접근 권한이 없습니다." }, 403);
  const source = categoryName(new URL(request.url).searchParams.get("category"));
  if (!validCategory(source)) return reply({ error: "카테고리를 확인해 주세요." }, 400);

  try {
    const sql = knowledgeDb();
    const rows = await sql`SELECT count(*)::int AS count FROM public.winglet_knowledge_documents
      WHERE category=${source} AND archived_at IS NULL AND visibility='private'`;
    return reply({ count: Number(rows[0]?.count ?? 0) });
  } catch {
    return reply({ error: "문서 수를 확인하지 못했습니다." }, 500);
  }
}

export async function POST(request: Request) {
  if (!knowledgeAllowed(await getUser()) || request.headers.get("origin") !== new URL(request.url).origin) {
    return reply({ error: "접근 권한이 없습니다." }, 403);
  }
  const body = await request.json().catch(() => null);
  const from = categoryName(body?.from);
  const to = categoryName(body?.to);
  if (!validCategory(to) || from === to) return reply({ error: "옮길 카테고리를 확인해 주세요." }, 400);

  try {
    const sql = knowledgeDb();
    if (body?.action === "move") {
      if (typeof body.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id)) {
        return reply({ error: "문서를 확인해 주세요." }, 400);
      }
      const rows = await sql`UPDATE public.winglet_knowledge_documents SET category=${to},category_override=true
        WHERE notion_id=${body.id}::uuid AND category=${from} AND archived_at IS NULL AND visibility='private'
        RETURNING notion_id`;
      return rows.length ? reply({ count: 1 }) : reply({ error: "문서 분류가 바뀌었습니다. 화면을 새로고침해 주세요." }, 409);
    }

    if (body?.action !== "remove" || !validCategory(from) ||
        !Number.isSafeInteger(body.expectedCount) || body.expectedCount < 1) {
      return reply({ error: "삭제할 카테고리와 이동 대상을 확인해 주세요." }, 400);
    }
    const rows = await sql`WITH candidates AS (
      SELECT notion_id FROM public.winglet_knowledge_documents
      WHERE category=${from} AND archived_at IS NULL AND visibility='private'
      ORDER BY notion_id FOR UPDATE
    ), moved AS (
      UPDATE public.winglet_knowledge_documents d SET category=${to},category_override=true
      FROM candidates c
      WHERE d.notion_id=c.notion_id AND (SELECT count(*) FROM candidates)=${body.expectedCount}
      RETURNING d.notion_id
    )
    SELECT count(*)::int AS count FROM moved`;
    const count = Number(rows[0]?.count ?? 0);
    return count ? reply({ count }) : reply({ error: "문서 수가 변경됐습니다. 창을 닫고 다시 시도해 주세요." }, 409);
  } catch {
    return reply({ error: "변경을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }
}
