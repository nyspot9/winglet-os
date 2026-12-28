import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";
import { syncFlights } from "@/lib/flights/calendar-sync";
export const dynamic="force-dynamic";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function owner(){const u=await getUser();if(!u||!knowledgeAllowed(u))return null;const id=(u as {id?:unknown}).id;return typeof id==="string"&&id===process.env.WINGLET_CALENDAR_OWNER_ID?id:null;}
export async function GET(){
 const id=await owner();if(!id)return reply({error:"unauthorized_or_owner_not_configured"},403);
 try{const sql=knowledgeDb();const rows=await sql`SELECT enabled,source_label,last_sync_at FROM public.winglet_calendar_sync_settings WHERE owner_id=${id}`;return reply({setting:rows[0]||null,googleConfigured:Boolean(process.env.WINGLET_GOOGLE_CLIENT_ID&&process.env.WINGLET_GOOGLE_CLIENT_SECRET&&process.env.WINGLET_GOOGLE_REFRESH_TOKEN)});}
 catch{return reply({error:"status_unavailable"},503);}
}
export async function POST(req:Request){
 if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"invalid_origin"},403);
 const id=await owner();if(!id)return reply({error:"unauthorized_or_owner_not_configured"},403);
 try{const result=await syncFlights(id);return reply(result,result.status==="partial"?409:200);}
 catch{return reply({error:"calendar_sync_failed"},503);}
}
