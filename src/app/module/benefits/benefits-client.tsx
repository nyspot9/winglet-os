"use client";
import { useEffect, useState } from "react";
import TaxPanel from "./tax-panel";
import { blankBenefit, estimatedRefund, MAX_BENEFITS, statuses, validBenefits, type Benefit } from "@/lib/benefits/model";
const money = (n: number) => n.toLocaleString("ko-KR")+"원";
const inputStyle = {width:"100%", padding:"10px", border:"1px solid #8893a3", borderRadius:8, background:"transparent", color:"inherit", boxSizing:"border-box" as const};
const panel = {border:"1px solid #8893a366", borderRadius:14, padding:16, marginBottom:16};
const grid = {display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:12};
export default function Benefits() {
  const [records,setRecords] = useState<Benefit[]>([]);
  const [revision,setRevision] = useState(0);
  const [ready,setReady] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("불러오는 중…");
  const [selected,setSelected] = useState("");
  const [view,setView] = useState<"benefits"|"tax">("benefits");
  useEffect(() => {
    let active = true;
    fetch("/api/benefits",{cache:"no-store"}).then(async res=>{
      const data=await res.json();
      if (!res.ok || !validBenefits(data.records)) throw Error(data.error || "불러오기 실패");
      if (active) {setRecords(data.records);setRevision(data.revision);setSelected(data.records.find((r:Benefit)=>!r.tax)?.id || "");setReady(true);setMessage("");}
    }).catch(e=>{if(active)setMessage(String(e.message || e));});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!dirty)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  const benefits=records.filter(r=>!r.tax);
  const current=benefits.find(r=>r.id===selected);
  function replace(next: Benefit[]) {setRecords(next);setDirty(true);setMessage("저장되지 않은 변경사항");}
  function edit(patch: Partial<Benefit>) {replace(records.map(r=>r.id===selected?{...r,...patch}:r));}
  async function save(){
    if(!ready||busy||!validBenefits(records)){setMessage("입력 형식을 확인해 주세요.");return;}
    setBusy(true);
    try {
      const res=await fetch("/api/benefits",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({records,revision})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||"저장 실패");
      setRevision(data.revision);setDirty(false);setMessage("저장 완료");
    }catch(e){setMessage(e instanceof Error?e.message:"저장 실패");}finally{setBusy(false);}
  }
  async function importFile(file: File | undefined) {
    if(!file)return;
    try{
      if(file.size>500000)throw Error("파일 용량 초과");
      const items:unknown=JSON.parse(await file.text());
      if(!validBenefits(items))throw Error("지원하지 않는 복지 JSON 형식");
      const existing=new Set(records.map(r=>r.id));
      const added=items.filter(r=>!existing.has(r.id));
      if(!validBenefits([...records,...added]))throw Error("최대 100개까지 관리할 수 있습니다.");
      if(!added.length){setMessage("이미 등록된 항목입니다.");return;}
      replace([...records,...added]);if(added[0].tax){setView("tax");}else{setSelected(added[0].id);setView("benefits");}
    }catch(e){setMessage(e instanceof Error?e.message:"가져오기 실패");}
  }
  return <main style={{maxWidth:1000,margin:"0 auto",padding:"24px 16px",lineHeight:1.6}}>
    <a href="/">← WINGLET OS</a>
    <h1>Pilot Benefits</h1><p>조종사 복지 · 공제회 · 보장 · 절세 관리</p>
    <p role="status">{message}</p>
    <section style={{...grid,marginBottom:20}}>
      <div style={panel}>가입 완료 월 회비<h2>{money(benefits.filter(r=>r.status==="가입 완료").reduce((a,r)=>a+r.monthlyFee,0))}</h2></div>
      <div style={panel}>기록한 누적 납입금<h2>{money(benefits.reduce((a,r)=>a+r.paid,0))}</h2></div>
      <div style={panel}>복지 항목<h2>{benefits.length}개</h2></div>
    </section>
    {!ready?<p>저장소 연결이 완료되어야 편집할 수 있습니다.</p>:<fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div style={{display:"flex",flexWrap:"wrap",gap:12,marginBottom:16}}>
        <button disabled={!dirty} onClick={save}>{busy?"저장 중…":"변경사항 저장"}</button>
        <label>복지 JSON 가져오기 <input type="file" accept=".json,application/json" onChange={e=>{void importFile(e.target.files?.[0]);e.target.value="";}}/></label>
      </div>
      <nav aria-label="관리 구분" style={{display:"flex",gap:10,marginBottom:16}}><button aria-pressed={view==="benefits"} onClick={()=>setView("benefits")}>공제 · 복지</button><button aria-pressed={view==="tax"} onClick={()=>setView("tax")}>세액 · 소득공제</button></nav>
      {view==="tax"?<TaxPanel records={records} replace={replace}/>:<>
      <button style={{marginBottom:16}} disabled={records.length>=MAX_BENEFITS} onClick={()=>{const r=blankBenefit(crypto.randomUUID());replace([...records,r]);setSelected(r.id);}}>+ 복지 항목 추가</button>
      <div style={{...grid,marginBottom:20}}>
        {benefits.map(r=><button key={r.id} aria-pressed={r.id===selected} onClick={()=>setSelected(r.id)} style={{...panel,margin:0,textAlign:"left",background:"transparent",color:"inherit",outline:r.id===selected?"2px solid #4c83c3":"none"}}><strong>{r.name}</strong><br/>{r.category} · {r.status}</button>)}
      </div>
      {current&&<section style={panel}>
        <h2>{current.name}</h2>
        <div style={grid}>
          <label>이름<input style={inputStyle} value={current.name} onChange={e=>edit({name:e.target.value})}/></label>
          <label>분류<input style={inputStyle} value={current.category} onChange={e=>edit({category:e.target.value})}/></label>
          <label>상태<select style={inputStyle} value={current.status} onChange={e=>edit({status:e.target.value as Benefit["status"]})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>가입 완료일<input style={inputStyle} type="date" value={current.start} onChange={e=>edit({start:e.target.value})}/></label>
          <label>정년 기준일<input style={inputStyle} type="date" value={current.retirement} onChange={e=>edit({retirement:e.target.value})}/></label>
          <label>현재 월 회비 (원)<input style={inputStyle} type="number" min={0} value={current.monthlyFee} onChange={e=>edit({monthlyFee:Number(e.target.value)})}/></label>
          <label>실제 누적 납입액 (원)<input style={inputStyle} type="number" min={0} value={current.paid} onChange={e=>edit({paid:Number(e.target.value)})}/></label>
          <label>조건부 반환율 (%)<input style={inputStyle} type="number" min={0} max={100} placeholder="미확인" value={current.refundPercent??""} onChange={e=>edit({refundPercent:e.target.value===""?null:Number(e.target.value)})}/></label>
        </div>
        <p>현재 기록 기준 조건부 반환 예상액: <strong>{estimatedRefund(current)===null?"미확인":money(estimatedRefund(current)!)}</strong> (확정 지급액 아님)</p>
        <h3>보상 및 유의사항</h3>
        <textarea rows={12} style={inputStyle} value={current.terms} onChange={e=>edit({terms:e.target.value})}/>
        <label>출처 / 원본 문서 위치<input style={inputStyle} value={current.source} onChange={e=>edit({source:e.target.value})}/></label>
        <h3>체크리스트 ({current.checklist.filter(c=>c.done).length}/{current.checklist.length})</h3>
        {current.checklist.map((c,i)=><div key={i} style={{display:"flex",gap:8,marginBottom:8,alignItems:"center"}}>
          <input type="checkbox" aria-label={c.label||"완료"} checked={c.done} onChange={e=>edit({checklist:current.checklist.map((v,j)=>j===i?{...v,done:e.target.checked}:v)})}/>
          <input aria-label="체크 항목" style={inputStyle} value={c.label} onChange={e=>edit({checklist:current.checklist.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/>
          <button aria-label="체크 항목 삭제" onClick={()=>edit({checklist:current.checklist.filter((_,j)=>j!==i)})}>×</button>
        </div>)}
        <button disabled={current.checklist.length>=40} onClick={()=>edit({checklist:[...current.checklist,{label:"새 항목",done:false}]})}>+ 체크 항목</button>
        <h3>주요 일정 / 자격 충족일</h3>
        {current.milestones.map((m,i)=><div key={i} style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:8}}>
          <input aria-label="일정 날짜" type="date" value={m.date} onChange={e=>edit({milestones:current.milestones.map((v,j)=>j===i?{...v,date:e.target.value}:v)})}/>
          <input aria-label="일정 내용" style={{...inputStyle,flex:1,minWidth:130}} value={m.label} onChange={e=>edit({milestones:current.milestones.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/>
          <button aria-label="일정 삭제" onClick={()=>edit({milestones:current.milestones.filter((_,j)=>j!==i)})}>×</button>
        </div>)}
        <button disabled={current.milestones.length>=40} onClick={()=>edit({milestones:[...current.milestones,{date:"",label:"새 일정"}]})}>+ 일정</button>
        <p><small>사번, 계좌번호, 의료정보 및 신분증은 입력하지 마세요. 가입 및 실제 납입 내역은 직접 확인 후 기록하세요.</small></p>
        <button onClick={()=>{if(confirm("이 항목을 삭제할까요? 저장 시 반영됩니다.")){const next=records.filter(r=>r.id!==selected);replace(next);setSelected(next.find(r=>!r.tax)?.id||"");}}}>항목 삭제</button>
      </section>}
      </>}
    </fieldset>}
  </main>;
}
