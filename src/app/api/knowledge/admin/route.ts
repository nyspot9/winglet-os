import {NextRequest,NextResponse} from "next/server";
import {getUser} from "@/lib/auth/server";
import {knowledgeAllowed} from "@/lib/knowledge/access";
import {knowledgeDb} from "@/lib/knowledge/db";
import {NOTION_ROOT_ID,notionChildren,notionDocument,notionReady} from "@/lib/knowledge/notion";
import {discoverKnowledge} from "@/lib/knowledge/discovery";
export const dynamic="force-dynamic";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store"};
async function authorize(){
 const user=await getUser();
 return user?knowledgeAllowed(user)?null:NextResponse.json({error:"forbidden"},{status:403}):NextResponse.json({error:"unauthorized"},{status:401});
}
async function summary(){
 const sql=knowledgeDb();
 const rows=await sql`SELECT count(*)::int AS total,
 count(*) FILTER(WHERE sync_status='pending')::int AS pending,
 count(*) FILTER(WHERE sync_status='synced')::int AS synced,
 count(*) FILTER(WHERE sync_status='error')::int AS errors,
 count(*) FILTER(WHERE body_text<>'')::int AS bodies
 FROM public.winglet_knowledge_documents WHERE archived_at IS NULL AND visibility='private'
     AND notion_url NOT LIKE '/module/knowledge/pdf/%'`;
 return rows[0];
}
export async function GET(){
 const denied=await authorize();if(denied)return denied;
 const result:{notion:string;rootPages?:number;database:string;progress?:any;details?:string}=
 {notion:notionReady()?"token_missing":"checking",database:"checking"};
 if(notionReady()){
  try{
   const blocks=await notionChildren(NOTION_ROOT_ID,1);
   result.notion="connected";
   result.rootPages=blocks.filter(b=>b.type==="child_page").length;
  }catch(e){result.notion="error";result.details=String(e).slice(0,170);}
 }
 try{result.progress=await summary();result.database="connected";}
 catch{result.database="error";}
 return NextResponse.json(result,{headers});
}
export async function POST(req:NextRequest){
 const denied=await authorize();if(denied)return denied;
 const origin=req.headers.get("origin");
 if(!origin||new URL(origin).origin!==new URL(req.url).origin)
   return NextResponse.json({error:"origin_mismatch"},{status:403});
 if(!notionReady())return NextResponse.json({error:"notion_not_configured"},{status:503});
 const command=await req.json().catch(()=>({}));
 if(command.action==="discover"){
  try{return NextResponse.json({ok:true,...await discoverKnowledge(),progress:await summary()},{headers});}
  catch(e){return NextResponse.json({error:"discovery_failed",message:String(e).slice(0,160)},{status:502});}
 }
 if(command.action==="sync"){
  try{
   const sql=knowledgeDb();
   const limit=Math.min(6,Math.max(1,Number(command.limit)||4));
   const rows=await sql`SELECT notion_id::text AS id,title
     FROM public.winglet_knowledge_documents
     WHERE archived_at IS NULL AND visibility='private'
     AND notion_url NOT LIKE '/module/knowledge/pdf/%'
     AND (sync_status='pending' OR (sync_status='error' AND sync_attempted_at<now()-interval '30 minutes'))
     ORDER BY CASE WHEN sync_status='pending' THEN 0 ELSE 1 END, synced_at ASC
     LIMIT ${limit}`;
   let updated=0,failed=0;
   for(const doc of rows){
    try{
      const data=await notionDocument(String(doc.id));
      await sql`UPDATE public.winglet_knowledge_documents SET body_text=${data.text},
      last_edited_time=${data.lastEditedTime},sync_status='synced',
      sync_attempted_at=now(),sync_error=NULL,synced_at=now()
      WHERE notion_id=${doc.id}::uuid AND visibility='private'`;
      updated++;
    }catch(e){
      failed++;
      await sql`UPDATE public.winglet_knowledge_documents
        SET sync_status='error',sync_attempted_at=now(),sync_error=${String(e).slice(0,180)}
        WHERE notion_id=${doc.id}::uuid`;
    }
   }
   return NextResponse.json({ok:true,updated,failed,progress:await summary()},{headers});
  }catch(e){return NextResponse.json({error:"sync_failed",detail:String(e).slice(0,180)},{status:503});}
 }
 return NextResponse.json({error:"unknown_action"},{status:400});
}
