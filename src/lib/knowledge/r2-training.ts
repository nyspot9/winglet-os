import "server-only";
import { S3Client } from "@aws-sdk/client-s3";
import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";

export async function trainingDocument(id: string) {
  const user = await getUser();
  if (!user || !knowledgeAllowed(user) || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sql = knowledgeDb();
  const rows = await sql`SELECT d.title, d.notion_url, t.object_key, t.toc FROM winglet_training_pdfs t
    JOIN winglet_knowledge_documents d ON d.notion_id=t.document_id
    WHERE d.notion_id::text=${id} AND d.archived_at IS NULL AND d.visibility='private'`;
  return rows[0] || null;
}
export function storage() {
  return new S3Client({ region: "auto", endpoint: "https://" + process.env.R2_ACCOUNT_ID + ".r2.cloudflarestorage.com",
    forcePathStyle: true, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! } });
}
