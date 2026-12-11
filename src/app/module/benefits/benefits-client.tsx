"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, ShieldCheck, Landmark, Plane, HeartPulse, Calculator, Settings2, Search, ChevronRight, Plus, CheckCircle2, Clock, AlertCircle, X, Wallet } from "lucide-react";
import { addDefaults, benefitSavings, blankBenefit, blankTax, categories, categoryFor, estimatedRefund, estimatedTaxSaving, isDefaultRecord, MAX_BENEFITS, mergeImported, presetFor, statuses, taxEligibility, taxKinds, validBenefits, type Benefit, type TaxDetail } from "@/lib/benefits/model";
import s from "./dashboard.module.css";

const yearNow=()=>Number(new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Asia/Seoul"}).format(new Date()));
const money=(n:number)=>n.toLocaleString("ko-KR")+"원";
const num=(v:string)=>v===""?null:Number(v);
const catLabel=(c:string)=>categories.find(x=>x.key===c)?.label??c;
const icons={Protection:ShieldCheck,Finance:Landmark,Travel:Plane,"Life & Health":HeartPulse};
function RecordIcon({record}:{record:Benefit}){
  const Icon=record.tax?Calculator:icons[categoryFor(record) as keyof typeof icons]??Wallet;
  return <span className={s.itemIcon}><Icon size={19}/></span>;
}
function sourceLink(source:string){return /^https:\/\//i.test(source)||source==="/module/crew";}
export default function Benefits(){
  const [records,setRecords]=useState<Benefit[]>([]);
  const latest=useRef<Benefit[]>([]);
  const revision=useRef(0);
  const editVersion=useRef(0), savedVersion=useRef(0);
  const inFlight=useRef(false), loaded=useRef(false);
  const [ready,setReady]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [busy,setBusy]=useState(false);
  const [blocked,setBlocked]=useState<""|"error"|"conflict">("");
  const [message,setMessage]=useState("복지 정보를 불러오는 중…");
  const [view,setView]=useState<"benefits"|"tax">("benefits");
  const [category,setCategory]=useState("전체");
  const [query,setQuery]=useState("");
  const [statusFilter,setStatusFilter]=useState("전체");
  const [selected,setSelected]=useState("");
  const [year,setYear]=useState(yearNow);
  const [settings,setSettings]=useState(false);
  const [showArchived,setShowArchived]=useState(false);
  const detailRef=useRef<HTMLElement|null>(null);
  useEffect(()=>{if(selected&&window.matchMedia("(max-width: 850px)").matches)detailRef.current?.scrollIntoView({block:"start",behavior:"smooth"});},[selected]);

  const replace=useCallback((next:Benefit[])=>{
    latest.current=next;editVersion.current++;
    setRecords(next);setDirty(true);
    setMessage("변경사항 저장 대기 중");
  },[]);
  useEffect(()=>{
    let active=true;
    fetch("/api/benefits",{cache:"no-store"}).then(async res=>{
      const data=await res.json();
      if(!res.ok||!validBenefits(data.records)||!Number.isSafeInteger(data.revision)||data.revision<0)throw Error(data.error||"불러오기 실패");
      if(!active)return;
      revision.current=data.revision;
      const next=addDefaults(data.records,yearNow());
      latest.current=next;loaded.current=true;
      setRecords(next);setReady(true);
      if(next.length!==data.records.length){editVersion.current++;setDirty(true);setMessage("기본 항목 등록 · 저장 대기 중");}
      else setMessage("저장 완료");
    }).catch(e=>{if(active)setMessage(String(e.message||e));});
    return()=>{active=false;};
  },[]);
  const save=useCallback(async()=>{
    if(!loaded.current||inFlight.current||editVersion.current===savedVersion.current)return;
    const snapshot=latest.current, version=editVersion.current;
    if(!validBenefits(snapshot)){setMessage("입력 형식을 확인해 주세요. 변경사항은 아직 저장되지 않았습니다.");return;}
    inFlight.current=true;setBusy(true);setMessage("자동 저장 중…");
    try{
      const res=await fetch("/api/benefits",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({records:snapshot,revision:revision.current})});
      const data=await res.json();
      if(!res.ok){
        setBlocked(res.status===409?"conflict":"error");
        throw Error(res.status===409?"다른 기기에서 수정되었습니다. 내보내기로 변경사항을 보관한 뒤 새로고침하세요.":data.error||"저장 실패");
      }
      if(!Number.isSafeInteger(data.revision)||data.revision<=revision.current)throw Error("저장 응답을 확인할 수 없습니다.");
      revision.current=data.revision;savedVersion.current=version;
      const pending=editVersion.current!==savedVersion.current;
      setDirty(pending);setBlocked("");setMessage(pending?"추가 변경사항 저장 대기 중":"저장 완료");
    }catch(e){
      setBlocked(b=>b||"error");setMessage(e instanceof Error?e.message:"저장 실패");
    }finally{inFlight.current=false;setBusy(false);}
  },[]);
  useEffect(()=>{
    if(!ready||!dirty||busy||blocked)return;
    const timer=setTimeout(()=>{void save();},850);
    return()=>clearTimeout(timer);
  },[records,ready,dirty,busy,blocked,save]);
  useEffect(()=>{
    if(!dirty)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  function patch(id:string,update:Partial<Benefit>){replace(latest.current.map(r=>r.id===id?{...r,...update}:r));}
  function editTax(id:string,update:Partial<TaxDetail>){const r=latest.current.find(x=>x.id===id);if(r?.tax)patch(id,{tax:{...r.tax,...update}});}
  function changeYear(y:number){setYear(y);setSelected("");const next=addDefaults(latest.current,y,false);if(next.length!==latest.current.length)replace(next);}
  function add(){
    if(latest.current.length>=MAX_BENEFITS)return;
    const r=blankBenefit(crypto.randomUUID());
    if(view==="tax"){r.name="새 절세 항목";r.category="Tax & Deduction";r.tax=blankTax(year);}
    else if(category!=="전체")r.category=category;
    setQuery("");setStatusFilter("전체");setShowArchived(false);setSelected(r.id);replace([...latest.current,r]);
  }
  function exportRecords(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(latest.current,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="winglet-benefits-"+year+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function importFile(file:File|undefined){
    if(!file)return;
    try{
      if(file.size>500000)throw Error("파일 용량 초과");
      const incoming:unknown=JSON.parse(await file.text());
      if(!validBenefits(incoming))throw Error("지원하지 않는 복지 JSON 형식");
      const next=mergeImported(latest.current,incoming);
      if(!validBenefits(next))throw Error("최대 "+MAX_BENEFITS+"개까지 관리할 수 있습니다.");
      if(next.length===latest.current.length){setMessage("새로운 항목 없음 · 기존 기록 유지");return;}
      replace(next);setMessage("새 항목 추가 · 기존 기록 유지");
    }catch(e){setMessage(e instanceof Error?e.message:"가져오기 실패");}
  }
  const benefits=records.filter(r=>!r.tax);
  const taxRecords=records.filter(r=>r.tax?.year===year);
  const relevant=view==="benefits"?benefits:taxRecords;
  const filtered=relevant.filter(r=>(view==="tax"||category==="전체"||categoryFor(r)===category)&&(statusFilter==="전체"||(r.tax?r.tax.eligibility:r.status)===statusFilter)&&(showArchived||r.status!=="종료")&&(!query||[r.name,r.category,presetFor(r)?.description??"",r.terms].some(v=>v.toLowerCase().includes(query.toLowerCase()))));
  const current=relevant.find(r=>r.id===selected);
  const tax=current?.tax;
  const verified=taxRecords.filter(r=>estimatedTaxSaving(r.tax!)!==null);
  const estimated=verified.reduce((sum,r)=>sum+(estimatedTaxSaving(r.tax!)??0),0);
  const actual=taxRecords.reduce((sum,r)=>sum+(r.tax!.actualSaving??0),0);
  const active=benefits.filter(r=>r.status==="가입 완료"||r.status==="관리 대상").length;
  const monthly=benefits.filter(r=>r.status==="가입 완료").reduce((sum,r)=>sum+r.monthlyFee,0);
  const paid=benefits.reduce((sum,r)=>sum+r.paid,0);
  const savings=benefitSavings(records,year);
  const metrics=view==="benefits"?[
    ["관리 중인 복지",active+" / "+benefits.length+"개","가입 완료 · 관리 대상"],
    ["월 납입금",money(monthly),"가입 완료 항목 기준"],
    [year+"년 복지 절감액",benefits.some(r=>r.savings?.[String(year)]!==undefined)?money(savings):"—","실제 기록한 순절감액"],
    [year+"년 예상 절세액",verified.length?money(estimated):"—","확인된 항목의 단순 합계"],
  ]:[
    ["귀속연도",year+"년","연말정산 · 연간 절세 관리"],
    ["예상 절세액",verified.length?money(estimated):"—","공제 대상액 × 적용률"],
    ["실제 절세액",taxRecords.some(r=>r.tax!.actualSaving!==null)?money(actual):"—","확인 후 직접 기록"],
    ["확인 필요",taxRecords.filter(r=>r.tax!.eligibility==="확인 필요").length+" / "+taxRecords.length+"개","공제 자격 확인"],
  ];
  function remove(r:Benefit){
    if(isDefaultRecord(r)||(!r.tax&&presetFor(r))){
      patch(r.id,r.tax?{tax:{...r.tax,eligibility:"적용 제외"}}:{status:"종료"});setSelected("");return;
    }
    if(confirm("이 항목을 삭제할까요? 자동 저장됩니다.")){replace(latest.current.filter(x=>x.id!==r.id));setSelected("");}
  }
  return <main className={s.shell}>
    <header className={s.header}><a className={s.back} href="/" onClick={e=>{if(dirty&&!confirm("아직 저장되지 않은 변경사항이 있습니다. 홈으로 이동할까요?"))e.preventDefault();}}><ArrowLeft size={17}/> WINGLET / OS</a><button className={s.iconButton} aria-label="설정" aria-expanded={settings} onClick={()=>setSettings(!settings)}><Settings2 size={20}/></button></header>
    <section className={s.hero}><div className={s.eyebrow}>05 / CREW WELFARE</div><h1>Pilot Benefits</h1><p>조종사 공제 · 보험 · 복지 · 절세</p><div className={s.saveRow} role="status">{blocked?<AlertCircle size={15}/>:busy||dirty?<Clock size={15}/>:ready?<CheckCircle2 size={15}/>:<Clock size={15}/>}<span>{blocked==="conflict"?"저장 충돌 · 내보내기 후 새로고침 필요":blocked==="error"?"저장 실패 · 다시 시도해 주세요":message}</span>{dirty&&!busy&&blocked!=="conflict"&&<button className={s.textButton} onClick={()=>{setBlocked("");void save();}}>지금 저장</button>}{blocked==="conflict"&&<button className={s.textButton} onClick={exportRecords}>변경사항 내보내기</button>}</div></section>
    {settings&&<section className={s.panel}><h2>설정 · 데이터</h2><p className={s.muted}>기존 항목은 가져오기에서 덮어쓰지 않습니다. 내보낸 파일에는 개인 기록이 포함될 수 있습니다.</p><div className={s.actions}><button className={s.button} disabled={!ready} onClick={exportRecords}>JSON 내보내기</button><label className={s.button}>JSON 가져오기<input className={s.file} type="file" accept=".json,application/json" disabled={!ready} onChange={e=>{void importFile(e.target.files?.[0]);e.target.value="";}}/></label><button className={s.button} disabled={!ready||dirty||busy} onClick={()=>location.reload()}>새로고침</button></div></section>}
    {!ready?<section className={s.panel}><p>{message}</p><button className={s.button} onClick={()=>location.reload()}>다시 불러오기</button></section>:<>
      <nav className={s.tabs} aria-label="관리 구분"><button aria-pressed={view==="benefits"} onClick={()=>{setView("benefits");setQuery("");setStatusFilter("전체");setSelected("");}}><ShieldCheck size={17}/> 공제 · 복지</button><button aria-pressed={view==="tax"} onClick={()=>{setView("tax");setQuery("");setStatusFilter("전체");setSelected("");}}><Calculator size={17}/> 세액 · 소득공제</button></nav>
      <div className={s.yearRow}><label htmlFor="benefits-year">귀속연도</label><select id="benefits-year" value={year} onChange={e=>changeYear(Number(e.target.value))}>{Array.from({length:101},(_,i)=>2100-i).map(y=><option key={y} value={y}>{y}년</option>)}</select></div>
      <section className={s.metrics}>{metrics.map(([label,value,desc])=><div className={s.metric} key={label}><span>{label}</span><strong>{value}</strong><small>{desc}</small></div>)}</section>
      {view==="benefits"?<p className={s.summary}>누적 실제 납입액 <strong>{money(paid)}</strong> · 기본 혜택은 가입 및 적용 조건 확인 후 관리하세요.</p>:<p className={s.summary}>예상액은 단순 추정이며 실제 환급액이 아닙니다. 세율·한도·중복 적용을 확인하세요. <a href="https://www.hometax.go.kr/" target="_blank" rel="noreferrer">홈택스 ↗</a></p>}
      {records.length>=MAX_BENEFITS&&<p role="status" className={s.summary}>관리 한도 {MAX_BENEFITS}개에 도달했습니다. 기존 항목은 보존되며 새로운 기본 항목이 일부 추가되지 않을 수 있습니다.</p>}
      <div className={s.workspace} data-detail={!!current}>
        <section className={s.listPanel} aria-label="항목 목록"><div className={s.listHead}><div><span className={s.eyebrow}>{view==="benefits"?"MY BENEFITS":"TAX CHECKLIST"}</span><h2>{view==="benefits"?"복지 관리":"절세 관리"} <small>{filtered.length}개</small></h2></div><button className={s.primary} disabled={records.length>=MAX_BENEFITS} onClick={add}><Plus size={16}/> 추가</button></div>
        <div className={s.search}><Search size={17}/><input aria-label="항목 검색" placeholder="혜택 이름 또는 키워드" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        {view==="benefits"&&<div className={s.filters}>{[{key:"전체",label:"전체"},...categories,...Array.from(new Set(benefits.map(categoryFor))).filter(c=>!categories.some(x=>x.key===c)).map(c=>({key:c,label:c}))].map(c=><button key={c.key} aria-pressed={category===c.key} onClick={()=>setCategory(c.key)}>{c.label}</button>)}</div>}
        <div className={s.listTools}><select aria-label="상태 필터" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>{["전체",...(view==="benefits"?statuses:taxEligibility)].map(x=><option key={x}>{x}</option>)}</select>{view==="benefits"&&<label><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)}/> 종료 포함</label>}</div>
        {filtered.length===0&&<p className={s.empty}>표시할 항목이 없습니다. 검색 또는 필터를 변경하세요.</p>}
        <div className={s.items}>{filtered.map(r=><button className={s.item} key={r.id} aria-pressed={selected===r.id} onClick={()=>setSelected(r.id)}><RecordIcon record={r}/><span className={s.itemCopy}><strong>{r.name}</strong><small>{r.tax?r.tax.kind:presetFor(r)?.description||catLabel(categoryFor(r))}</small><span className={s.itemStatus}>{r.tax?r.tax.eligibility:r.status}</span></span><ChevronRight size={17} className={s.chevron}/></button>)}</div></section>
        <section ref={detailRef} className={s.detail} aria-label="항목 상세">{current?<><div className={s.detailHeader}><RecordIcon record={current}/><div><span className={s.eyebrow}>{tax?"TAX & DEDUCTION":catLabel(categoryFor(current))}</span><h2>{current.name}</h2></div><button className={s.iconButton} aria-label="상세 닫기" onClick={()=>setSelected("")}><X size={19}/></button></div>
          <div className={s.formGrid}><label>항목명<input maxLength={200} value={current.name} onChange={e=>patch(current.id,{name:e.target.value})}/></label>
          {tax?<><label>공제 유형<select value={tax.kind} onChange={e=>editTax(current.id,{kind:e.target.value as TaxDetail["kind"]})}>{taxKinds.map(k=><option key={k}>{k}</option>)}</select></label><label>적용 여부<select value={tax.eligibility} onChange={e=>editTax(current.id,{eligibility:e.target.value as TaxDetail["eligibility"]})}>{taxEligibility.map(k=><option key={k}>{k}</option>)}</select></label><label>공제 대상액 (원)<input type="number" min={0} max={1e10} value={tax.eligibleAmount??""} onChange={e=>editTax(current.id,{eligibleAmount:num(e.target.value)})}/></label><label>적용률 / 세율 차이 (%)<input type="number" min={0} max={100} step="0.01" value={tax.rate??""} onChange={e=>editTax(current.id,{rate:num(e.target.value)})}/></label><label>실제 절세액 (원)<input type="number" min={0} max={1e10} value={tax.actualSaving??""} onChange={e=>editTax(current.id,{actualSaving:num(e.target.value)})}/></label></>:<>
          <label>분류<input list="benefit-categories" maxLength={200} value={current.category} onChange={e=>patch(current.id,{category:e.target.value})}/><datalist id="benefit-categories">{categories.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</datalist></label>
          <label>상태<select value={current.status} onChange={e=>patch(current.id,{status:e.target.value as Benefit["status"]})}>{statuses.map(k=><option key={k}>{k}</option>)}</select></label><label>가입일<input type="date" value={current.start} onChange={e=>patch(current.id,{start:e.target.value})}/></label><label>정년 예정일<input type="date" value={current.retirement} onChange={e=>patch(current.id,{retirement:e.target.value})}/></label><label>월 납입금 (원)<input type="number" min={0} max={1e10} value={current.monthlyFee} onChange={e=>patch(current.id,{monthlyFee:Number(e.target.value)})}/></label><label>실제 누적 납입액 (원)<input type="number" min={0} max={1e10} value={current.paid} onChange={e=>patch(current.id,{paid:Number(e.target.value)})}/></label><label>조건부 반환율 (%)<input type="number" min={0} max={100} value={current.refundPercent??""} placeholder="미확인" onChange={e=>patch(current.id,{refundPercent:num(e.target.value)})}/></label><label>{year}년 실제 순절감액 (원)<input type="number" min={0} max={1e10} value={current.savings?.[String(year)]??""} onChange={e=>{const next={...current.savings};if(e.target.value==="")delete next[String(year)];else next[String(year)]=Number(e.target.value);patch(current.id,{savings:next});}}/></label>
          </>}</div>
          <div className={s.estimate}><span>{tax?"예상 절세액":"조건부 반환 예상액"}</span><strong>{tax?(estimatedTaxSaving(tax)===null?"확인 필요":money(estimatedTaxSaving(tax)!)):(estimatedRefund(current)===null?"미확인":money(estimatedRefund(current)!))}</strong><small>{tax?"실제 환급액 아님 · 한도 및 결정세액 확인":"확정 지급액 아님 · 공제 규정 확인"}</small></div>
          {tax&&<p className={s.muted}>소득공제·비과세는 한계세율, 세액공제는 적용률, 과세특례는 세율 차이를 입력. 구간별 공제율이 다르면 별도 항목으로 나누세요.</p>}
          <label className={s.field}>조건 · 확인 메모<textarea rows={5} maxLength={12000} value={current.terms} onChange={e=>patch(current.id,{terms:e.target.value})}/></label>
          <label className={s.field}>출처 / 원본 위치<input maxLength={1000} value={current.source} onChange={e=>patch(current.id,{source:e.target.value})}/></label>
          {sourceLink(current.source)&&<a className={s.source} href={current.source} target={current.source.startsWith("/")?"_self":"_blank"} rel="noreferrer">관련 사이트 열기 <ArrowUpRight size={15}/></a>}
          <h3>체크리스트 <small>{current.checklist.filter(c=>c.done).length}/{current.checklist.length}</small></h3><div className={s.progress}><span style={{width:(current.checklist.length?current.checklist.filter(c=>c.done).length/current.checklist.length*100:0)+"%"}}/></div>
          {current.checklist.map((c,i)=><div className={s.editRow} key={i}><input type="checkbox" aria-label={c.label||"완료"} checked={c.done} onChange={e=>patch(current.id,{checklist:current.checklist.map((v,j)=>j===i?{...v,done:e.target.checked}:v)})}/><input aria-label="체크 항목" maxLength={300} value={c.label} onChange={e=>patch(current.id,{checklist:current.checklist.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/><button className={s.iconButton} aria-label="체크 항목 삭제" onClick={()=>patch(current.id,{checklist:current.checklist.filter((_,j)=>j!==i)})}><X size={16}/></button></div>)}
          <button className={s.button} disabled={current.checklist.length>=40} onClick={()=>patch(current.id,{checklist:[...current.checklist,{label:"새 확인 항목",done:false}]})}><Plus size={16}/> 확인 항목</button>
          <h3>주요 일정</h3>{current.milestones.map((m,i)=><div className={s.dateRow} key={i}><input aria-label="일정 날짜" type="date" value={m.date} onChange={e=>patch(current.id,{milestones:current.milestones.map((v,j)=>j===i?{...v,date:e.target.value}:v)})}/><input aria-label="일정 내용" maxLength={300} value={m.label} onChange={e=>patch(current.id,{milestones:current.milestones.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/><button className={s.iconButton} aria-label="일정 삭제" onClick={()=>patch(current.id,{milestones:current.milestones.filter((_,j)=>j!==i)})}><X size={16}/></button></div>)}
          <button className={s.button} disabled={current.milestones.length>=40} onClick={()=>patch(current.id,{milestones:[...current.milestones,{date:"",label:"새 일정"}]})}><Plus size={16}/> 일정 추가</button>
          <div className={s.detailFoot}><button className={s.textButton} onClick={()=>remove(current)}>{isDefaultRecord(current)||(!current.tax&&presetFor(current))?(tax?"적용 제외로 변경":"종료로 변경"):"항목 삭제"}</button></div>
        </>:<div className={s.emptyDetail}><ShieldCheck size={34}/><h2>혜택을 선택하세요</h2><p>왼쪽 목록에서 혜택을 선택하면 가입 조건, 실제 납입금, 체크리스트를 관리할 수 있습니다.</p><small>기본 제공 항목은 가입 사실을 의미하지 않습니다.</small></div>}</section>
      </div>
      {current&&<button className={s.mobileClose} onClick={()=>{setSelected("");window.scrollTo({top:0,behavior:"smooth"});}}>목록으로 돌아가기</button>}
      <footer className={s.footer}>개인 기록은 서버의 계정별 저장소에 보관됩니다. 주민번호·계좌번호·의료정보는 기록하지 마세요. 실제 혜택은 사내 규정과 공식 안내 확인 후 이용하세요.</footer>
    </>}
  </main>;
}
