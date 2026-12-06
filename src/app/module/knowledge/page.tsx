import {redirect,notFound} from "next/navigation";
import {getUser,isAuthConfigured} from "@/lib/auth/server";
import {knowledgeAllowed} from "@/lib/knowledge/access";
import {knowledgeDb} from "@/lib/knowledge/db";
import Explorer from "./explorer";
import type { TrainingPdf } from "./training-panel";
import {knowledgeDocuments} from "./seed";
export const dynamic="force-dynamic";
type Doc={id:string;title:string;category:string;url:string};
export default async function Page(){
 if(!isAuthConfigured())redirect("/sign-in");
 const user=await getUser();
 if(!user)redirect("/sign-in");
 if(!knowledgeAllowed(user))notFound();
 let documents:Doc[]=[...knowledgeDocuments];
 try{
  const sql=knowledgeDb();
  const rows=await sql`SELECT notion_id::text AS id,title,category,notion_url AS url
     FROM public.winglet_knowledge_documents
     WHERE archived_at IS NULL AND visibility='private'
     ORDER BY category,title LIMIT 3000`;
  if(rows.length>100)documents=rows.map(r=>({id:String(r.id),title:String(r.title),category:String(r.category),url:String(r.url)}));
 }catch{}
 let pdfs: Record<string, TrainingPdf> = {};
 try {
  const sql = knowledgeDb();
  const rows = await sql`SELECT t.document_id::text AS id, t.toc,
      COALESCE(to_jsonb(t)->>'page_count', to_jsonb(t)->>'pages') AS page_count
    FROM winglet_training_pdfs t
    JOIN winglet_knowledge_documents d ON d.notion_id=t.document_id
    WHERE d.archived_at IS NULL AND d.visibility='private'`;
  pdfs = Object.fromEntries(rows.map(row => {
    const id = String(row.id);
    const count = Number(row.page_count);
    return [id, { id, toc: Array.isArray(row.toc) ? row.toc : [], pageCount: Number.isSafeInteger(count) && count > 0 ? count : null }];
  }));
 } catch {}
 try {
  const sql = knowledgeDb();
  const jobs = await sql`SELECT document_id::text AS id,status,next_page,total_pages FROM public.winglet_training_pdf_index_jobs`;
  for (const job of jobs) {
    const pdf = pdfs[String(job.id)];
    if (!pdf) continue;
    pdf.indexJob = { status: String(job.status), nextPage: Number(job.next_page), totalPages: job.total_pages ? Number(job.total_pages) : null };
    pdf.pageCount ??= pdf.indexJob.totalPages;
  }
 } catch {}
 return <Explorer docs={documents} pdfs={pdfs}/>;
}