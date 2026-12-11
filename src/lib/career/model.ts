export const hourKeys = ["total","jet","multiCrew","fbw","type","pic","sic","recent"] as const;
export type HourKey = typeof hourKeys[number];
export const hourLabels: Record<HourKey,string> = {total:"Total Time",jet:"Jet Time",multiCrew:"Multi-Crew",fbw:"Airbus FBW",type:"Type Time",pic:"PIC",sic:"SIC",recent:"Recent Time"};
export const airlines = [
["Emirates","Middle East","https://www.emiratesgroupcareers.com/pilots/"],["Qatar Airways","Middle East","https://careers.qatarairways.com/"],["Etihad Airways","Middle East","https://careers.etihad.com/"],["Riyadh Air","Middle East","https://www.riyadhair.com/"],["flydubai","Middle East","https://careers.flydubai.com/"],["Air Arabia","Middle East","https://careers.airarabia.com/"],["Cathay Pacific","Asia Pacific","https://careers.cathaypacific.com/"],["Singapore Airlines","Asia Pacific","https://www.singaporeair.com/"],["EVA Air","Asia Pacific","https://www.evaair.com/"],["STARLUX Airlines","Asia Pacific","https://www.starlux-airlines.com/"],["China Airlines","Asia Pacific","https://www.china-airlines.com/"],["HK Express","Asia Pacific","https://www.hkexpress.com/"],["Hong Kong Airlines","Asia Pacific","https://www.hongkongairlines.com/"],["Peach Aviation","Asia Pacific","https://www.flypeach.com/"],["Jetstar Japan","Asia Pacific","https://www.jetstar.com/"]
] as const;
export const stages=["조사 중","관심","지원 준비","지원 완료","면접","오퍼","보류"] as const;
export const moneyKeys=["netIncome","housing","benefits","living","education","other","switchCost"] as const;
export type MoneyKey=typeof moneyKeys[number];
export type Money=Record<MoneyKey,number|null>;
export type Candidate={name:string;role:string;status:string;requirements:Partial<Record<HourKey,number|null>>;source:string;checked:string;deadline:string;conditions:string;notes:string;money:Money};
export type Career={profile:{employer:string;aircraft:string;rank:string;license:string;english:string;medical:string;asOf:string;hours:Record<HourKey,number|null>;monthly:Record<HourKey,number|null>};candidates:Candidate[];baseline:Money;tasks:Record<string,boolean>;cvNotes:string};
export const blankMoney=():Money=>({netIncome:null,housing:null,benefits:null,living:null,education:null,other:null,switchCost:null});
const blankHours=()=>Object.fromEntries(hourKeys.map(k=>[k,null])) as Record<HourKey,number|null>;
export const blankCandidate=(name:string):Candidate=>({name,role:"First Officer",status:"조사 중",requirements:{},source:"",checked:"",deadline:"",conditions:"",notes:"",money:blankMoney()});
export const defaultCareer=():Career=>({profile:{employer:"",aircraft:"",rank:"",license:"",english:"",medical:"",asOf:"",hours:blankHours(),monthly:blankHours()},candidates:[],baseline:blankMoney(),tasks:{},cvNotes:""});
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const str=(x:unknown)=>typeof x==="string"&&x.length<=12000;
const num=(x:unknown)=>x===null||(typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1e12);
const fields=(x:unknown,keys:readonly string[])=>obj(x)&&keys.every(k=>num(x[k]));
export function validCareer(x:unknown):x is Career{
 if(!obj(x)||!obj(x.profile)||!Array.isArray(x.candidates)||x.candidates.length>100||!fields(x.baseline,moneyKeys)||!obj(x.tasks)||!Object.values(x.tasks).every(v=>typeof v==="boolean")||!str(x.cvNotes))return false;
 const p=x.profile;
 return ["employer","aircraft","rank","license","english","medical","asOf"].every(k=>str(p[k]))&&fields(p.hours,hourKeys)&&fields(p.monthly,hourKeys)&&new Set(x.candidates.map(c=>obj(c)?c.name:null)).size===x.candidates.length&&x.candidates.every(c=>obj(c)&&["name","role","status","source","checked","deadline","conditions","notes"].every(k=>str(c[k]))&&obj(c.requirements)&&Object.entries(c.requirements).every(([k,v])=>hourKeys.includes(k as HourKey)&&num(v))&&fields(c.money,moneyKeys));
}
export function eligibility(p:Career["profile"],c:Candidate){
 const req=hourKeys.filter(k=>c.requirements[k]!=null);
 const missing=req.filter(k=>p.hours[k]==null);
 const gaps=req.filter(k=>p.hours[k]!=null&&p.hours[k]!<c.requirements[k]!);
 const months=gaps.map(k=>p.monthly[k]&&p.monthly[k]!>0?Math.ceil((c.requirements[k]!-p.hours[k]!)/p.monthly[k]!):null);
 return {label:!req.length?"요건 미확인":missing.length?"경력 입력 필요":gaps.length?"시간 요건 미충족":"입력된 시간 요건 충족",months:!req.length||missing.length||months.some(m=>m===null)?null:Math.max(0,...months.map(m=>m??0)),gaps,missing};
}
export function annualSavings(m:Money){return moneyKeys.filter(k=>k!=="switchCost").some(k=>m[k]===null)?null:m.netIncome!+m.housing!+m.benefits!-m.living!-m.education!-m.other!;}
export function projection(m:Money,years:number){const a=annualSavings(m);return a===null||m.switchCost===null?null:a*years-m.switchCost;}
