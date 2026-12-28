import { timingSafeEqual } from "node:crypto";
import { syncFlights } from "@/lib/flights/calendar-sync";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(req:Request) {
 const secret=process.env.CRON_SECRET;
 const expected=Buffer.from("Bearer "+(secret||""));
 const actual=Buffer.from(req.headers.get("authorization")||"");
 if(!secret||expected.length!==actual.length||!timingSafeEqual(expected,actual))return reply({error:"unauthorized"},401);
 try{const result=await syncFlights(process.env.WINGLET_CALENDAR_OWNER_ID||"");return reply(result,result.status==="partial"?409:200);}
 catch{return reply({error:"calendar_sync_failed"},503);}
}
