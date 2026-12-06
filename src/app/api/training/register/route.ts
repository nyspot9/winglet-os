import { randomUUID } from "node:crypto";
import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";
import { storage } from "@/lib/knowledge/r2-training";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  if (!knowledgeAllowed(await getUser())) return reply({ error: "접근 권한이 없습니다." }, 403);
  const query = new URL(request.url).searchParams;
  const prefix = query.get("prefix") ?? "";
  const cursor = query.get("cursor") ?? undefined;
  if (prefix.length > 1024 || (cursor?.length ?? 0) > 4096) {
    return reply({ error: "검색어가 너무 깁니다." }, 400);
  }

  const client = storage();
  try {
    const objects = await client.send(new ListObjectsV2Command({
      Bucket: process.env.R2_BUCKET_NAME!,
      Prefix: prefix,
      ContinuationToken: cursor,
      MaxKeys: 250,
    }), { abortSignal: AbortSignal.timeout(12000) });
    const candidates = (objects.Contents ?? []).flatMap(file =>
      file.Key && /\.pdf$/i.test(file.Key) ? [{ key: file.Key, modifiedAt: file.LastModified?.toISOString() ?? null }] : [],
    );
    const sql = knowledgeDb();
    const used = candidates.length ? await sql`SELECT object_key FROM public.winglet_training_pdfs
      WHERE object_key IN (SELECT jsonb_array_elements_text(${JSON.stringify(candidates.map(file => file.key))}::jsonb))` : [];
    const linked = new Set(used.map(row => String(row.object_key)));
    return reply({
      files: candidates.filter(file => !linked.has(file.key)),
      cursor: objects.NextContinuationToken ?? null,
    });
  } catch {
    return reply({ error: "PDF 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." }, 502);
  } finally {
    client.destroy();
  }
}

export async function POST(request: Request) {
  if (!knowledgeAllowed(await getUser())) return reply({ error: "접근 권한이 없습니다." }, 403);
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return reply({ error: "WINGLET 화면에서 다시 시도해 주세요." }, 403);
  }
  let body: { key?: unknown; title?: unknown; category?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "등록 정보를 확인해 주세요." }, 400);
  }
  const key = typeof body?.key === "string" ? body.key : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const category = typeof body?.category === "string" ? body.category.trim() : "";
  if (!/\.pdf$/i.test(key) || Buffer.byteLength(key) > 1024 ||
      !title || title.length > 180 || !category || category.length > 100) {
    return reply({ error: "PDF 파일, 제목, 카테고리를 확인해 주세요." }, 400);
  }

  const client = storage();
  let size = 0;
  try {
    const head = await client.send(new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!, Key: key, Range: "bytes=0-7",
    }), { abortSignal: AbortSignal.timeout(12000) });
    const signature = await head.Body?.transformToString();
    size = Number(head.ContentRange?.split("/").at(-1));
    if (!signature?.startsWith("%PDF-") || !Number.isSafeInteger(size) || size < 8) {
      return reply({ error: "선택한 파일이 유효한 PDF인지 확인해 주세요." }, 422);
    }
  } catch {
    return reply({ error: "원본을 읽지 못했습니다. R2에서 파일을 확인해 주세요." }, 502);
  } finally {
    client.destroy();
  }

  const id = randomUUID();
  const url = "/module/knowledge/pdf/" + id;
  const queue = size <= 64 * 1024 * 1024;
  try {
    const sql = knowledgeDb();
    await sql`WITH document AS (
      INSERT INTO public.winglet_knowledge_documents(notion_id,title,category,notion_url,visibility,sync_status)
      VALUES (${id}::uuid,${title},${category},${url},'private','synced')
      RETURNING notion_id
    ), attachment AS (
      INSERT INTO public.winglet_training_pdfs(document_id,object_key,toc)
      SELECT notion_id,${key},'[]'::jsonb FROM document
      RETURNING document_id
    )
    INSERT INTO public.winglet_training_pdf_index_jobs(document_id)
    SELECT document_id FROM attachment WHERE ${queue}`;
    return reply({ id, url, queued: queue }, 201);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return reply({ error: "이미 등록된 PDF입니다. 문서 목록을 확인해 주세요." }, 409);
    }
    return reply({ error: "문서를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }
}
