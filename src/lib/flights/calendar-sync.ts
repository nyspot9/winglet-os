import { knowledgeDb } from "@/lib/knowledge/db";

type Flight = {event_id:string; flight_date:string; flight_number:string; origin:string; destination:string; dep:string; arr:string};
type Settings = {owner_id:string; calendar_id:string};
const day = (iso:string) => new Date(Date.parse(iso)+9*3600000).toISOString().slice(0,10);
export function monthWindow(now=new Date()) {
  const kst=new Date(now.getTime()+9*3600000);
  const start=new Date(Date.UTC(kst.getUTCFullYear(),kst.getUTCMonth(),1));
  const end=new Date(Date.UTC(kst.getUTCFullYear(),kst.getUTCMonth()+2,1));
  return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
}
async function token() {
  const client_id=process.env.WINGLET_GOOGLE_CLIENT_ID, client_secret=process.env.WINGLET_GOOGLE_CLIENT_SECRET, refresh_token=process.env.WINGLET_GOOGLE_REFRESH_TOKEN;
  if(!client_id||!client_secret||!refresh_token) throw new Error("google_not_configured");
  const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:"refresh_token"}),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw new Error("google_auth_failed");
  const body=await response.json();
  if(typeof body.access_token!=="string"||!body.access_token) throw new Error("google_auth_failed");
  return body.access_token as string;
}
export async function syncFlights(owner:string) {
  if(!owner||owner!==process.env.WINGLET_CALENDAR_OWNER_ID) throw new Error("owner_not_configured");
  const sql=knowledgeDb();
  const settings=await sql`SELECT owner_id, calendar_id FROM public.winglet_calendar_sync_settings WHERE owner_id=${owner} AND enabled`;
  if(settings.length!==1) throw new Error("source_not_configured");
  const setting=settings[0] as Settings;
  const {start,end}=monthWindow();
  const access=await token();
  const rows:Flight[]=[];
  let next:string|undefined;
  const seenPages=new Set<string>();
  do {
    const url=new URL("https://www.googleapis.com/calendar/v3/calendars/"+encodeURIComponent(setting.calendar_id)+"/events");
    url.search=new URLSearchParams({timeMin:start+"T00:00:00+09:00",timeMax:end+"T00:00:00+09:00",singleEvents:"true",showDeleted:"false",maxResults:"2500",fields:"nextPageToken,items(id,summary,status,start(dateTime),end(dateTime))",...(next?{pageToken:next}:{})}).toString();
    const response=await fetch(url,{headers:{Authorization:"Bearer "+access},cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!response.ok) throw new Error("calendar_read_failed");
    const data=await response.json();
    if(!Array.isArray(data.items)) throw new Error("invalid_calendar_response");
    for(const item of data.items) {
      const m=typeof item.summary==="string"&&item.summary.match(/^(KE[0-9]+) · ([A-Z]{3})-([A-Z]{3})$/);
      if(!m||item.status!=="confirmed") continue;
      const dep=item.start?.dateTime,arr=item.end?.dateTime;
      const offset=/(?:Z|[+-][0-9]{2}:[0-9]{2})$/;
      if(typeof dep!=="string"||typeof arr!=="string"||!offset.test(dep)||!offset.test(arr)||!Number.isFinite(Date.parse(dep))||!Number.isFinite(Date.parse(arr))||Date.parse(dep)>=Date.parse(arr)||typeof item.id!=="string"||!item.id) throw new Error("invalid_flight_event");
      const flight_date=day(dep);
      if(flight_date<start||flight_date>=end) continue;
      rows.push({event_id:item.id,flight_date,flight_number:m[1],origin:m[2],destination:m[3],dep,arr});
    }
    next=data.nextPageToken;
    if(next&&(typeof next!=="string"||seenPages.has(next)||seenPages.size>=10)) throw new Error("calendar_pagination_failed");
    if(next) seenPages.add(next);
  } while(next);
  if(new Set(rows.map(r=>r.event_id)).size!==rows.length||new Set(rows.map(r=>[r.flight_date,r.flight_number,r.origin,r.destination].join("|"))).size!==rows.length) throw new Error("duplicate_source_event");
  // All source pages are validated before any write. Match event ID first, then
  // the unique natural key; never overwrite a different linked source or hidden row.
  const result=await sql`
    WITH active AS (
      SELECT owner_id,calendar_id FROM public.winglet_calendar_sync_settings
      WHERE owner_id=${owner} AND calendar_id=${setting.calendar_id} AND enabled FOR UPDATE
    ), incoming AS (
      SELECT i.* FROM active CROSS JOIN jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      AS i(event_id text,flight_date date,flight_number text,origin text,destination text,dep timestamptz,arr timestamptz)
    ), candidates AS (
      SELECT i.*, a.owner_id,a.calendar_id,coalesce(s.id,k.id) AS matched_id,
      ((s.id IS NOT NULL AND k.id IS NOT NULL AND s.id<>k.id)
        OR s.hidden_at IS NOT NULL OR k.hidden_at IS NOT NULL
        OR (k.id IS NOT NULL AND k.calendar_event_id IS NOT NULL AND
            (k.calendar_source IS DISTINCT FROM a.calendar_id OR k.calendar_event_id IS DISTINCT FROM i.event_id))) AS conflict
      FROM incoming i CROSS JOIN active a
      LEFT JOIN public.winglet_my_flights s ON s.owner_id=a.owner_id AND s.calendar_source=a.calendar_id AND s.calendar_event_id=i.event_id
      LEFT JOIN public.winglet_my_flights k ON k.owner_id=a.owner_id AND k.flight_date=i.flight_date AND k.flight_number=i.flight_number AND k.origin=i.origin AND k.destination=i.destination
    ), checked AS (
      SELECT c.*, (c.conflict OR (matched_id IS NOT NULL AND count(*) OVER(PARTITION BY matched_id)>1)) AS blocked FROM candidates c
    ), changed AS (
      UPDATE public.winglet_my_flights f SET flight_date=c.flight_date,flight_number=c.flight_number,origin=c.origin,destination=c.destination,
        calendar_source=c.calendar_id,calendar_event_id=c.event_id,scheduled_departure=c.dep,scheduled_arrival=c.arr,
        calendar_synced_at=now(),updated_at=now()
      FROM checked c WHERE f.id=c.matched_id AND NOT c.blocked AND
      (f.flight_date,f.flight_number,f.origin,f.destination,f.calendar_source,f.calendar_event_id,f.scheduled_departure,f.scheduled_arrival)
      IS DISTINCT FROM (c.flight_date,c.flight_number,c.origin,c.destination,c.calendar_id,c.event_id,c.dep,c.arr)
      RETURNING f.id
    ), added AS (
      INSERT INTO public.winglet_my_flights(owner_id,flight_date,flight_number,origin,destination,calendar_source,calendar_event_id,scheduled_departure,scheduled_arrival,calendar_synced_at)
      SELECT owner_id,flight_date,flight_number,origin,destination,calendar_id,event_id,dep,arr,now() FROM checked
      WHERE matched_id IS NULL AND NOT blocked RETURNING id
    ), missing AS (
      SELECT count(*) AS n FROM public.winglet_my_flights f JOIN active a ON f.owner_id=a.owner_id AND f.calendar_source=a.calendar_id
      WHERE f.flight_date>=${start}::date AND f.flight_date<${end}::date AND f.hidden_at IS NULL AND f.calendar_event_id IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM incoming i WHERE i.event_id=f.calendar_event_id)
    ), stamp AS (
      UPDATE public.winglet_calendar_sync_settings s SET last_sync_at=now() FROM active a
      WHERE s.owner_id=a.owner_id AND NOT EXISTS(SELECT 1 FROM checked WHERE blocked)
      RETURNING last_sync_at
    )
    SELECT (SELECT count(*) FROM active) AS active,(SELECT count(*) FROM incoming) AS source_count,
      (SELECT count(*) FROM added) AS added,(SELECT count(*) FROM changed) AS changed,
      (SELECT count(*) FROM checked WHERE blocked) AS conflicts,(SELECT n FROM missing) AS missing,
      (SELECT last_sync_at FROM stamp) AS last_sync_at
  `;
  const r=result[0];
  if(!r||Number(r.active)!==1||Number(r.source_count)!==rows.length) throw new Error("source_changed");
  return {status:Number(r.conflicts)?"partial":"success",source:rows.length,added:Number(r.added),changed:Number(r.changed),conflicts:Number(r.conflicts),missing:Number(r.missing),lastSyncAt:r.last_sync_at??null,start,end};
}
