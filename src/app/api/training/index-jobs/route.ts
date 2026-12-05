import { timingSafeEqual, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { storage } from "@/lib/knowledge/r2-training";
import { knowledgeDb } from "@/lib/knowledge/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_PAGES_PER_RUN = 24;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
type TextPage = { page_number: number; page_text: string };
export async function GET(req: Request) {
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);
  const sql = knowledgeDb();
  const started = Date.now();
  const lease = randomUUID();
  const jobs = await sql`WITH candidate AS (
    SELECT j.document_id, t.object_key FROM winglet_training_pdf_index_jobs j
    JOIN winglet_training_pdfs t ON t.document_id = j.document_id
    JOIN winglet_knowledge_documents d ON d.notion_id = j.document_id
    WHERE d.archived_at IS NULL AND d.visibility = 'private'
      AND (j.status = 'pending' OR (j.status = 'running' AND j.lease_until < now()))
    ORDER BY j.updated_at, j.document_id LIMIT 1 FOR UPDATE OF j SKIP LOCKED
  )
  UPDATE winglet_training_pdf_index_jobs j SET status = 'running',
    lease_token = ${lease}::uuid, lease_until = now() + interval '5 minutes',
    attempt_count = attempt_count + 1, updated_at = now(), last_error = NULL
  FROM candidate c WHERE j.document_id = c.document_id
  RETURNING j.document_id, j.next_page, j.source_etag, c.object_key`;
  const job = jobs[0];
  if (!job) return json({ status: "idle" });
  const id = String(job.document_id);
  const key = String(job.object_key);
  let stage = "storage";
  let client: ReturnType<typeof storage> | undefined;
  let task: { destroy(): Promise<void> } | undefined;
  try {
    client = storage();
    const input = { Bucket: process.env.R2_BUCKET_NAME!, Key: key };
    const head = await client.send(new HeadObjectCommand(input), { abortSignal: AbortSignal.timeout(12000) });
    const size = head.ContentLength;
    const etag = head.ETag;
    if (!size || size > MAX_BYTES || !etag) throw new Error("FILE_LIMIT_OR_MISSING_ETAG");
    const object = await client.send(new GetObjectCommand({ ...input, IfMatch: etag }), {
      abortSignal: AbortSignal.timeout(25000),
    });
    if (!object.Body || object.ContentLength !== size) throw new Error("INVALID_OBJECT");
    const data = await object.Body.transformToByteArray();
    if (data.byteLength !== size || data.byteLength > MAX_BYTES) throw new Error("INVALID_SIZE");

    stage = "pdf-parser";
    // Externalize PDF.js on Node so its native dependencies and fake worker resolve at runtime.
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const require = createRequire(import.meta.url);
    const assets = dirname(require.resolve("pdfjs-dist/package.json"));
    const loading = pdfjs.getDocument({
      data, useSystemFonts: false, disableFontFace: true,
      cMapUrl: join(assets, "cmaps") + sep, cMapPacked: true,
      standardFontDataUrl: join(assets, "standard_fonts") + sep,
      wasmUrl: join(assets, "wasm") + sep,
    });
    task = loading;
    const pdf = await loading.promise;
    const total = pdf.numPages;
    if (!Number.isSafeInteger(total) || total < 1 || total > 10000) throw new Error("INVALID_PAGE_COUNT");
    const next = job.source_etag === etag ? Math.min(Number(job.next_page), total + 1) : 1;
    const owned = await sql`UPDATE winglet_training_pdf_index_jobs SET source_etag = ${etag},
      next_page = ${next}, total_pages = ${total}, updated_at = now()
      WHERE document_id = ${id}::uuid AND lease_token = ${lease}::uuid RETURNING document_id`;
    if (!owned.length) throw new Error("LEASE_LOST");

    stage = "extract";
    let batch: TextPage[] = [];
    let cursor = next;
    let empty = 0;
    async function flush() {
      if (!batch.length) return;
      const after = batch[batch.length - 1].page_number + 1;
      const rows = await sql`WITH active AS (
        UPDATE winglet_training_pdf_index_jobs j SET next_page = ${after}, updated_at = now()
        FROM winglet_training_pdfs t, winglet_knowledge_documents d
        WHERE j.document_id = ${id}::uuid AND j.lease_token = ${lease}::uuid
          AND t.document_id = j.document_id AND t.object_key = ${key}
          AND d.notion_id = j.document_id AND d.archived_at IS NULL AND d.visibility = 'private'
        RETURNING j.document_id
      )
      INSERT INTO winglet_training_pdf_pages
        (document_id, page_number, source_key, page_text, total_pages, source_etag)
      SELECT active.document_id, p.page_number, ${key}, p.page_text, ${total}, ${etag}
      FROM active CROSS JOIN jsonb_to_recordset(${JSON.stringify(batch)}::jsonb)
        AS p(page_number integer, page_text text)
      ON CONFLICT (document_id, page_number) DO UPDATE SET
        source_key = EXCLUDED.source_key, page_text = EXCLUDED.page_text,
        total_pages = EXCLUDED.total_pages, source_etag = EXCLUDED.source_etag, indexed_at = now()
      RETURNING page_number`;
      if (rows.length !== batch.length) throw new Error("LEASE_OR_SOURCE_CHANGED");
      cursor = after;
      batch = [];
    }
    for (let number = next; number <= total && number < next + MAX_PAGES_PER_RUN; number++) {
      if (Date.now() - started > 42000) break;
      const page = await pdf.getPage(number);
      try {
        const content = await page.getTextContent();
        const value = content.items.map(item =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""
        ).join("").replace(/\u0000/g, "").trim();
        if (value.length > 60000) throw new Error("PAGE_TEXT_LIMIT");
        if (!value) empty++;
        batch.push({ page_number: number, page_text: value });
        if (batch.length >= 5) await flush();
      } finally { page.cleanup(); }
    }
    await flush();
    stage = "finish";
    const status = cursor > total ? "complete" : "pending";
    await sql`UPDATE winglet_training_pdf_index_jobs SET status = ${status},
      lease_token = NULL, lease_until = NULL, updated_at = now()
      WHERE document_id = ${id}::uuid AND lease_token = ${lease}::uuid`;
    return json({ status, processed: cursor - next, total, empty });
  } catch {
    // Never return raw PDF content, signed URLs, credentials, object keys, or parser errors.
    await sql`UPDATE winglet_training_pdf_index_jobs SET status = 'error',
      last_error = ${stage}, lease_token = NULL, lease_until = NULL, updated_at = now()
      WHERE document_id = ${id}::uuid AND lease_token = ${lease}::uuid`;
    return json({ status: "error", stage }, 502);
  } finally {
    if (task) await task.destroy().catch(() => {});
    client?.destroy();
  }
}
