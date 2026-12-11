"use client";
import { useState } from "react";
import { blankBenefit, blankTax, estimatedTaxSaving, MAX_BENEFITS, taxKinds, taxEligibility, type Benefit, type TaxDetail } from "@/lib/benefits/model";
const money = (n: number) => n.toLocaleString("ko-KR")+"원";
const field = {width:"100%",padding:10,border:"1px solid #8893a3",borderRadius:8,background:"transparent",color:"inherit",boxSizing:"border-box" as const};
const grid = {display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12};
const panel = {border:"1px solid #8893a366",borderRadius:14,padding:16,marginBottom:16};
const home = "https://www.hometax.go.kr/";
const presets: {key:string;name:string;kind:TaxDetail["kind"];terms:string;source:string;checks:string[]}[] = [
  {key:"foreign",name:"국외근로소득",kind:"비과세",terms:"국제선 근무 및 해당 보수의 비과세 요건과 월별 급여명세서 반영액 확인. 이미 반영된 비과세는 추가 환급액으로 중복 계산하지 않음.",source:"https://www.law.go.kr/법령/소득세법시행령",checks:["급여명세서 확인","비과세 금액 및 적용 월 확인"]},
  {key:"union",name:"조종사노조비",kind:"세액공제",terms:"해당 귀속연도 노동조합 및 상급단체 회계공시 요건과 기부금 납입증명서 확인.",source:"https://labor.moel.go.kr/",checks:["회계공시 확인","납입증명서 확보"]},
  {key:"alpak",name:"ALPA-K 공제회·협회비",kind:"대상 미확인",terms:"공제회비의 세법상 공제 자격은 별개. 연말정산 증명서 발행 및 법적 근거 확인 전 절세액에 포함하지 않음.",source:"https://alpak.or.kr/",checks:["협회 문의","증명서 및 공제 근거 확인"]},
  {key:"mortgage",name:"장기주택저당차입금 이자",kind:"소득공제",terms:"귀속연도 세대 주택 수, 취득 당시 기준시가, 차입 및 상환 조건, 해당연도 공제한도 확인.",source:home,checks:["주택 수 확인","대출약정 및 이자상환증명서 확인"]},
  {key:"pension",name:"연금저축·IRP",kind:"세액공제",terms:"개인납입액, 총급여별 세액공제율, 합산한도 확인. 공제대상액에는 확인된 한도만 입력.",source:home,checks:["연금저축·IRP 납입내역 확인","합산한도 및 적용률 확인"]},
  {key:"creditunion",name:"직장신협 예탁금·출자금",kind:"과세특례",terms:"가입시점, 소득요건, 과세특례 대상 및 적용세율 확인. 입력률은 일반과세 대비 실제 세율 차이.",source:"https://www.cu.co.kr/",checks:["조합원 자격 확인","과세구분 및 소득요건 확인"]},
  {key:"donation",name:"고향사랑기부금",kind:"세액공제",terms:"주소지 제한 및 귀속연도 구간별 공제율 확인. 구간이 다르면 확인된 공제액을 별도 기록.",source:"https://ilovegohyang.go.kr/",checks:["기부 내역 확인","세액공제 대상 확인"]},
  {key:"dependents",name:"부양가족 인적공제",kind:"소득공제",terms:"나이·소득·생계 요건 및 다른 가족의 중복 공제 여부 확인.",source:home,checks:["부양가족 요건 확인","중복 공제 확인"]},
  {key:"insurance",name:"보장성보험료",kind:"세액공제",terms:"공제대상 보험 및 연간 합산한도 확인. 면허상실보험의 대상 여부는 상품별 확인.",source:home,checks:["보험료 납입증명서 확인","공제대상 여부 확인"]},
  {key:"medical",name:"의료비",kind:"세액공제",terms:"총급여 기준 문턱, 실손보험금 차감 및 대상별 공제율 확인.",source:home,checks:["의료비 간소화 자료 확인","실손보험금 차감 확인"]},
];
export default function TaxPanel({records,replace}:{records:Benefit[];replace:(next:Benefit[])=>void}) {
  const [year,setYear]=useState(new Date().getFullYear());
  const [selected,setSelected]=useState("");
  const currentYear=records.filter(r=>r.tax?.year===year);
  const current=currentYear.find(r=>r.id===selected);
  const currentTax=current?.tax;
  const pending=currentYear.filter(r=>estimatedTaxSaving(r.tax!)===null).length;
  const estimate=currentYear.reduce((a,r)=>a+(estimatedTaxSaving(r.tax!)??0),0);
  const actual=currentYear.reduce((a,r)=>a+(r.tax!.actualSaving??0),0);
  const idFor=(key:string)=>"tax-"+year+"-"+key;
  const missing=presets.filter(p=>!records.some(r=>r.id===idFor(p.key)));
  function seed() {
    const added=missing.slice(0,MAX_BENEFITS-records.length).map(p=>({
      ...blankBenefit(idFor(p.key)),name:p.name,category:"Tax & Deduction",tax:blankTax(year,p.kind),
      terms:p.terms,source:p.source,checklist:p.checks.map(label=>({label,done:false})),
    }));
    if(added.length){replace([...records,...added]);setSelected(added[0].id);}
  }
  function edit(patch: Partial<Benefit>) {
    replace(records.map(r=>r.id===selected?{...r,...patch}:r));
  }
  function editTax(patch:Partial<TaxDetail>) {
    if(currentTax)edit({tax:{...currentTax,...patch}});
  }
  const amount=(v:string)=>v===""?null:Number(v);
  return <section style={panel}>
    <h2>Tax &amp; Deduction</h2>
    <p>귀속연도별 절세 항목과 증빙 관리. 공제 대상액·적용률은 해당 연도 공식 자료를 확인한 후 입력하세요.</p>
    <label>귀속연도 <select style={{...field,maxWidth:160}} value={year} onChange={e=>{setYear(Number(e.target.value));setSelected("");}}>{Array.from({length:101},(_,i)=>2100-i).map(y=><option key={y} value={y}>{y}년</option>)}</select></label>
    <div style={{...grid,marginTop:16}}>
      <div style={panel}>확인된 항목 예상 절세액<h2>{money(estimate)}</h2></div>
      <div style={panel}>기록한 실제 절세액<h2>{money(actual)}</h2></div>
      <div style={panel}>계산 미확정<h2>{pending} / {currentYear.length}</h2></div>
    </div>
    <p><small>단순 추정치이며 실제 연말정산 환급액과 다릅니다. 비과세·소득공제 간 상호 영향, 누진세율, 공제 한도, 결정세액은 별도 확인. 동일 금액 중복 입력 금지.</small></p>
    <div style={{display:"flex",flexWrap:"wrap",gap:10,marginBottom:16}}>
      <button disabled={!missing.length||records.length>=MAX_BENEFITS} onClick={seed}>기본 체크리스트 추가 ({missing.length})</button>
      <button disabled={records.length>=MAX_BENEFITS} onClick={()=>{const r={...blankBenefit(crypto.randomUUID()),name:"새 절세 항목",category:"Tax & Deduction",tax:blankTax(year)};replace([...records,r]);setSelected(r.id);}}>+ 직접 추가</button>
      <a href={home} target="_blank" rel="noreferrer">홈택스</a>
    </div>
    <div style={{...grid,marginBottom:16}}>{currentYear.map(r=><button key={r.id} aria-pressed={selected===r.id} onClick={()=>setSelected(r.id)} style={{...panel,margin:0,textAlign:"left",background:"transparent",color:"inherit",outline:selected===r.id?"2px solid #4c83c3":"none"}}><strong>{r.name}</strong><br/>{r.tax!.kind} · {r.tax!.eligibility}<br/>{estimatedTaxSaving(r.tax!)===null?"미확정":money(estimatedTaxSaving(r.tax!)!)}</button>)}</div>
    {current&&currentTax&&<section style={panel}>
      <h3>{current.name}</h3>
      <div style={grid}>
        <label>항목명<input style={field} value={current.name} onChange={e=>edit({name:e.target.value})}/></label>
        <label>공제 유형<select style={field} value={currentTax.kind} onChange={e=>editTax({kind:e.target.value as TaxDetail["kind"]})}>{taxKinds.map(k=><option key={k}>{k}</option>)}</select></label>
        <label>적용 여부<select style={field} value={currentTax.eligibility} onChange={e=>editTax({eligibility:e.target.value as TaxDetail["eligibility"]})}>{taxEligibility.map(k=><option key={k}>{k}</option>)}</select></label>
        <label>확인된 공제 대상액 (원)<input type="number" min={0} max={1e10} style={field} value={currentTax.eligibleAmount??""} onChange={e=>editTax({eligibleAmount:amount(e.target.value)})}/></label>
        <label>적용률 / 세율 차이 (%)<input type="number" min={0} max={100} step="0.01" style={field} value={currentTax.rate??""} onChange={e=>editTax({rate:amount(e.target.value)})}/></label>
        <label>실제 확인된 절세액 (원)<input type="number" min={0} max={1e10} style={field} value={currentTax.actualSaving??""} onChange={e=>editTax({actualSaving:amount(e.target.value)})}/></label>
      </div>
      <p>예상 절세액: <strong>{estimatedTaxSaving(currentTax)===null?"확인 필요":money(estimatedTaxSaving(currentTax)!)}</strong></p>
      <p><small>소득공제·비과세는 한계세율, 세액공제는 해당 적용률, 과세특례는 일반세율과 실제 세율의 차이를 입력합니다. 구간별 공제율이 다른 경우 별도 항목으로 나누세요.</small></p>
      <label>공제 조건 / 확인 메모<textarea rows={4} style={field} value={current.terms} onChange={e=>edit({terms:e.target.value})}/></label>
      <label>공식 출처<input style={field} value={current.source} onChange={e=>edit({source:e.target.value})}/></label>
      {/^https:\/\//.test(current.source)&&<a href={current.source} target="_blank" rel="noreferrer">출처 열기</a>}
      <h3>증빙 체크리스트</h3>
      {current.checklist.map((c,i)=><div key={i} style={{display:"flex",gap:8,marginBottom:6,alignItems:"center"}}><input type="checkbox" aria-label={c.label||"완료"} checked={c.done} onChange={e=>edit({checklist:current.checklist.map((v,j)=>j===i?{...v,done:e.target.checked}:v)})}/><input aria-label="증빙 항목" style={field} value={c.label} onChange={e=>edit({checklist:current.checklist.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/><button aria-label="증빙 항목 삭제" onClick={()=>edit({checklist:current.checklist.filter((_,j)=>j!==i)})}>×</button></div>)}
      <button disabled={current.checklist.length>=40} onClick={()=>edit({checklist:[...current.checklist,{label:"새 증빙",done:false}]})}>+ 증빙 항목</button>
      <button onClick={()=>{if(confirm("이 절세 항목을 삭제할까요? 저장 시 반영됩니다.")){replace(records.filter(r=>r.id!==selected));setSelected("");}}}>항목 삭제</button>
    </section>}
    <p><small>주민번호·계좌번호·급여명세서 원본·의료정보는 기록하지 마세요. 변경사항은 상단 저장 버튼으로 저장합니다.</small></p>
  </section>;
}
