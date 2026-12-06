import {NextRequest,NextResponse} from "next/server";
import {knowledgeDb} from "@/lib/knowledge/db";
import {notionDocument,notionReady} from "@/lib/knowledge/notion";
export const dynamic="force-dynamic";export const maxDuration=60;
export async function GET(req:NextRequest){
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.get("authorization")!=="Bearer "+secret)
  return NextResponse.json({error:"unauthorized"},{status:401});
 if(!notionReady())return NextResponse.json({error:"notion_not_configured"},{status:503});
 try{
  const sql=knowledgeDb();
  const limit=Math.min(8,Math.max(1,Number(req.nextUrl.searchParams.get("limit")||"6")));
  const rows=await sql`SELECT notion_id::text AS id
  FROM public.winglet_knowledge_documents WHERE archived_at IS NULL AND visibility='private'
  AND notion_url NOT LIKE '/module/knowledge/pdf/%'
  ORDER BY CASE WHEN sync_status='pending' THEN 0 WHEN sync_status='synced' THEN 1 ELSE 2 END,
  sync_attempted_at ASC NULLS FIRST LIMIT ${limit}`;
  let updated=0,failed=0;
  for(const doc of rows){
   try{
    const item=await notionDocument(String(doc.id));
    await sql`UPDATE public.winglet_knowledge_documents SET
    body_text=${item.text},last_edited_time=${item.lastEditedTime},
    sync_status='synced',sync_attempted_at=now(),sync_error=NULL,synced_at=now()
    WHERE notion_id=${doc.id}::uuid AND visibility='private'`;
    updated++;
   }catch(e){
    failed++;
    await sql`UPDATE public.winglet_knowledge_documents
      SET sync_status='error',sync_attempted_at=now(),sync_error=${String(e).slice(0,180)}
      WHERE notion_id=${doc.id}::uuid`;
   }
  }
  return NextResponse.json({ok:true,updated,failed,total:rows.length});
 }catch(e){return NextResponse.json({error:"sync_database_unavailable",detail:String(e).slice(0,160)},{status:503});}
}
