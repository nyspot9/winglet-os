"use client";
import {useEffect,useState} from "react";
import {ArrowLeft,ExternalLink,Building2,CalendarDays,Plane,ShieldCheck,Star,Settings2,Plus,Clock,Link as LinkIcon} from "lucide-react";
import {defaults,loadPortals,safeUrl,type Portal} from "@/lib/company/model";
import s from "./company.module.css";
const icons={hanway:Building2,crewlink:CalendarDays,iflight:Plane,okta:ShieldCheck};
export default function Company({accountKey}:{accountKey:string}){
 const key="winglet-company-v1:"+accountKey;
 const [items,setItems]=useState<Portal[]>(defaults),[ready,setReady]=useState(false),[editing,setEditing]=useState<Portal|null>(null),[error,setError]=useState(""),[status,setStatus]=useState(""),[filter,setFilter]=useState("all");
 useEffect(()=>{try{setItems(loadPortals(localStorage.getItem(key)));}catch{setStatus("이 브라우저에서 로컬 저장을 사용할 수 없습니다.");}setReady(true);},[key]);
 function change(next:Portal[]){setItems(next);try{localStorage.setItem(key,JSON.stringify(next));setStatus("이 기기에 저장됨");}catch{setStatus("저장 실패 · 화면에만 유지됨");}}
 function edit(p:Portal){setEditing({...p});setError("");}
 function save(){if(!editing)return;const name=editing.name.trim(),url=editing.url.trim();if(!name){setError("사이트 이름을 입력하세요.");return;}const clean=url?safeUrl(url):"";if(clean===null){setError("HTTPS 공식 사이트의 시작 주소만 입력하세요. 로그인 토큰, 쿼리, 해시 및 계정 정보는 저장할 수 없습니다.");return;}const next={...editing,name,url:clean};change(items.some(p=>p.id===next.id)?items.map(p=>p.id===next.id?next:p):[...items,next]);setEditing(null);}
 function record(id:string){change(items.map(p=>p.id===id?{...p,lastOpened:new Date().toISOString()}:p));}
 function add(){if(items.length>=50)return;edit({id:crypto.randomUUID(),name:"",subtitle:"",description:"",url:"",favorite:false,lastOpened:""});}
 const shown=items.filter(p=>filter!=="favorites"||p.favorite).sort((a,b)=>filter==="recent"?b.lastOpened.localeCompare(a.lastOpened):Number(b.favorite)-Number(a.favorite));
 return <main className={s.shell}><a className={s.back} href="/"><ArrowLeft size={16}/> WINGLET OS</a><header className={s.header}><div><p className={s.kicker}>07 / COMPANY PORTAL</p><h1>Company workspace.</h1><p>대한항공 업무 시스템 통합 바로가기</p></div><button className={s.button} disabled={!ready||items.length>=50} onClick={add}><Plus size={18}/> 사이트 추가</button></header>
 <div className={s.notice}><ShieldCheck size={21}/><div><strong>회사 인증은 공식 사이트에서 직접 진행</strong><p>WINGLET은 ID, 비밀번호, Okta 토큰을 저장하지 않습니다. 주소·즐겨찾기·최근 클릭 기록은 이 브라우저에만 저장됩니다.</p></div></div>
 <nav className={s.tabs} aria-label="보기">{[["all","전체"],["favorites","즐겨찾기"],["recent","최근 접속"]].map(([v,t])=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{t}</button>)}</nav>
 <div className={s.grid}>{shown.map(p=>{const Icon=icons[p.id as keyof typeof icons]??LinkIcon;const url=safeUrl(p.url);return <article key={p.id} className={s.card}><div className={s.top}><span className={s.icon}><Icon size={25}/></span><div className={s.heading}><h2>{p.name}</h2><small>{p.subtitle||"Workspace"}</small></div><button className={s.iconButton} disabled={!ready} aria-label={p.favorite?"즐겨찾기 해제":"즐겨찾기 추가"} aria-pressed={p.favorite} onClick={()=>change(items.map(x=>x.id===p.id?{...x,favorite:!x.favorite}:x))}><Star size={20} fill={p.favorite?"currentColor":"none"}/></button></div><p>{p.description}</p><small className={s.address}>{url?new URL(url).hostname:"주소 등록 필요"}</small><div className={s.actions}>{url&&ready?<a className={s.primary} href={url} target="_blank" rel="noopener noreferrer" onClick={()=>record(p.id)}>열기 <ExternalLink size={16}/></a>:<button className={s.primary} disabled={!ready} onClick={()=>edit(p)}>주소 등록</button>}<button className={s.button} disabled={!ready} onClick={()=>edit(p)}><Settings2 size={16}/> 설정</button></div><small className={s.recent}><Clock size={13}/> {p.lastOpened?"최근 클릭 "+new Date(p.lastOpened).toLocaleString("ko-KR"):"클릭 기록 없음"}</small></article>;})}</div>
 {shown.length===0&&<p>표시할 사이트가 없습니다.</p>}
 <section className={s.notice}><div><strong>AI Intelligence · 추후 연결</strong><p>Dot / ChatGPT Work 정보 조회는 별도 승인과 회사 정책 확인 후 연동합니다. 현재 페이지는 바로가기 전용입니다.</p></div></section>
 <p role="status" className={s.recent}>{status}</p>
 {editing&&<div className={s.overlay}><section role="dialog" aria-modal="true" aria-label="사이트 설정" className={s.dialog}><h2>사이트 설정</h2>{(["name","subtitle","description","url"] as const).map((k,i)=><label key={k}>{["이름","영문 설명","업무 설명","공식 시작 주소 (HTTPS)"][i]}<input type={k==="url"?"url":"text"} value={editing[k]} onChange={e=>setEditing({...editing,[k]:e.target.value})} placeholder={k==="url"?"https://…":""} maxLength={k==="url"?2000:200}/></label>)}<p>회사에서 안내한 정확한 주소인지 확인한 후 등록하세요.</p>{error&&<p role="alert" className={s.error}>{error}</p>}<div className={s.actions}><button className={s.primary} onClick={save}>저장</button><button className={s.button} onClick={()=>setEditing(null)}>취소</button>{!defaults.some(p=>p.id===editing.id)&&items.some(p=>p.id===editing.id)&&<button className={s.button} onClick={()=>{change(items.filter(p=>p.id!==editing.id));setEditing(null);}}>삭제</button>}</div></section></div>}
 </main>;
}
