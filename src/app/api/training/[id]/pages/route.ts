import { trainingDocument } from "@/lib/knowledge/r2-training";
import { knowledgeDb } from "@/lib/knowledge/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
type Context = { params: Promise<{ id: string }> };
type PageRow = { page_number: number; page_text: string };

export async function GET(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const doc = await trainingDocument(id);
  if (!doc) return json({ error: "Not found" }, 404);
  const sql = knowledgeDb();
  const key = String(doc.object_key);
  const query = new URL(req.url).searchParams;
  const requested = query.get("page");
  if (requested !== null) {
    const page = Number(requested);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return json({ error: "Invalid page" }, 400);
    const rows = await sql`SELECT page_number, page_text, total_pages, indexed_at
      FROM winglet_training_pdf_pages WHERE document_id = ${id}::uuid
      AND source_key = ${key} AND page_number = ${page}`;
    if (!rows[0]) return json({ error: "Page not indexed" }, 404);
    return json({ title: doc.title, source: "PDF text layer; verify against original", ...rows[0],
      original: "/api/training/" + id + "/pdf?mode=stream#page=" + page });
  }
  const rows = await sql`SELECT page_number, length(page_text) AS text_length, total_pages
    FROM winglet_training_pdf_pages WHERE document_id = ${id}::uuid AND source_key = ${key}
    ORDER BY page_number`;
  return json({ title: doc.title, pages: rows });
}

export async function POST(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const doc = await trainingDocument(id);
  if (!doc) return json({ error: "Not found" }, 404);
  // Browser-only, same-origin write; no public or bearer-token bypass.
  if (req.headers.get("origin") !== new URL(req.url).origin ||
      !req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Forbidden" }, 403);
  }
  if (Number(req.headers.get("content-length") || 0) > 900000) return json({ error: "Request too large" }, 413);
  let payload: { total_pages?: unknown; pages?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 700000) return json({ error: "Request too large" }, 413);
    payload = JSON.parse(raw);
    if (!payload || typeof payload !== "object") return json({ error: "Invalid JSON" }, 400);
  } catch { return json({ error: "Invalid JSON" }, 400); }
  const total = payload.total_pages;
  const pages = payload.pages;
  if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 1 || total > 10000 ||
      !Array.isArray(pages) || pages.length < 1 || pages.length > 5) return json({ error: "Invalid batch" }, 400);
  const clean: PageRow[] = [];
  const seen = new Set<number>();
  for (const row of pages) {
    if (!row || typeof row !== "object" || !Number.isSafeInteger(row.page_number) ||
        row.page_number < 1 || row.page_number > total || seen.has(row.page_number) ||
        typeof row.page_text !== "string" || row.page_text.length > 60000) {
      return json({ error: "Invalid page" }, 400);
    }
    seen.add(row.page_number);
    clean.push({ page_number: row.page_number, page_text: row.page_text.replace(/\u0000/g, "") });
  }
  const sql = knowledgeDb();
  await sql`INSERT INTO winglet_training_pdf_pages (document_id, page_number, source_key, page_text, total_pages)
    SELECT ${id}::uuid, p.page_number, ${String(doc.object_key)}, p.page_text, ${total}
    FROM jsonb_to_recordset(${JSON.stringify(clean)}::jsonb) AS p(page_number integer, page_text text)
    ON CONFLICT (document_id, page_number) DO UPDATE SET
      source_key = EXCLUDED.source_key, page_text = EXCLUDED.page_text,
      total_pages = EXCLUDED.total_pages, indexed_at = now()`;
  return json({ saved: clean.length });
}
