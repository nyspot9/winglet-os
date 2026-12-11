export type Portal={id:string;name:string;subtitle:string;description:string;url:string;favorite:boolean;lastOpened:string};
export const defaults:Portal[]=[
{id:"hanway",name:"HANWAY",subtitle:"Corporate Portal",description:"회사 공지 · 인사 · 복지 · 사내 규정",url:"https://hanway.koreanair.com",favorite:true,lastOpened:""},
{id:"crewlink",name:"CrewLink",subtitle:"Crew Management",description:"로스터 · 근무 일정 · 훈련",url:"https://crewlink.koreanair.com",favorite:true,lastOpened:""},
{id:"iflight",name:"iFlight",subtitle:"Flight Operations",description:"비행 준비 · 운항 정보",url:"https://iflightke.ibsplc.aero/iflight-cwp/web/getMainPage",favorite:true,lastOpened:""},
{id:"okta",name:"Okta",subtitle:"Authentication",description:"회사 통합 로그인 · 계정 인증",url:"",favorite:false,lastOpened:""}];
export function safeUrl(value:string):string|null{
 try{const u=new URL(value.trim());if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||!u.hostname||u.hostname==="localhost"||!u.hostname.includes("."))return null;return u.href;}catch{return null;}
}
export function loadPortals(raw:string|null):Portal[]{
 if(!raw)return defaults.map(p=>({...p}));try{const x=JSON.parse(raw);if(!Array.isArray(x))throw Error();const seen=new Set<string>();const saved:Portal[]=x.filter((p:unknown):p is Portal=>{if(!p||typeof p!=="object")return false;const a=p as Portal;if(!["id","name","subtitle","description","url","lastOpened"].every(k=>typeof a[k as keyof Portal]==="string")||typeof a.favorite!=="boolean"||seen.has(a.id)||!a.name.trim()||(a.url!==""&&!safeUrl(a.url)))return false;seen.add(a.id);return true;});return [...saved.map(p=>p.id==="iflight"&&!p.url?{...p,url:defaults.find(d=>d.id==="iflight")!.url}:p),...defaults.filter(p=>!seen.has(p.id)).map(p=>({...p}))].slice(0,50);}catch{return defaults.map(p=>({...p}));}
}
