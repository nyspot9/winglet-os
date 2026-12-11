"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import s from "./question-bank.module.css";

const kinds = {multiple_choice:"객관식",true_false:"O / X",short_answer:"단답형",descriptive:"서술형",scenario:"시나리오"} as const;
const states = {unverified:"미검증",verified:"검증 완료",conflict:"출처 불일치",outdated:"개정 확인 필요"} as const;
type Kind=keyof typeof kinds;
type Verification=keyof typeof states;
type Category={id:string;parent_id:string|null;name:string;path:string};
type Question={id:string;category_id:string;kind:Kind;prompt:string;choices:string[];correct_index:number|null;answer:string;explanation:string;tags:string[];source:string;source_revision:string;verification:Verification};
type Draft=Omit<Question,"id"> & {id?:string};
const blank=(category_id:string):Draft=>({category_id,kind:"multiple_choice",prompt:"",choices:["","","",""],correct_index:null,answer:"",explanation:"",tags:[],source:"",source_revision:"",verification:"unverified"});
const choiceKind=(kind:Kind)=>kind==="multiple_choice"||kind==="true_false";

export default function QuestionBank(){
 const [categories,setCategories]=useState<Category[]>([]);
 const [questions,setQuestions]=useState<Question[]>([]);
 const [category,setCategory]=useState("");
 const [kind,setKind]=useState("");
 const [verification,setVerification]=useState("");
 const [query,setQuery]=useState("");
 const [page,setPage]=useState(1);
 const [more,setMore]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [draft,setDraft]=useState<Draft|null>(null);
 const [tagText,setTagText]=useState("");
 const [categoryForm,setCategoryForm]=useState<null|"add"|"rename">(null);
 const [categoryName,setCategoryName]=useState("");
 const [parent,setParent]=useState("");
 const [active,setActive]=useState("");
 const [picked,setPicked]=useState<number|null>(null);
 const [response,setResponse]=useState("");
 const [revealed,setRevealed]=useState(false);
 const current=questions.find(q=>q.id===active);
 const path=(id:string)=>categories.find(c=>c.id===id)?.path||"카테고리";
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);
  setError("");
  const timer=setTimeout(async()=>{
   try {
    const params=new URLSearchParams({category,kind,verification,q:query,page:String(page)});
    const res=await fetch("/api/question-bank?"+params,{cache:"no-store",signal:controller.signal});
    const data=await res.json();
    if(!res.ok) throw Error(data.error||"조회 실패");
    if(controller.signal.aborted) return;
    setCategories(data.categories);setQuestions(data.questions);setMore(data.hasMore);
    setActive(prev=>data.questions.some((q:Question)=>q.id===prev)?prev:data.questions[0]?.id||"");
   } catch(e){if(!controller.signal.aborted){setError(e instanceof Error?e.message:"조회 실패");setQuestions([]);setMore(false);}}
   finally{if(!controller.signal.aborted)setLoading(false);}
  },180);
  return()=>{clearTimeout(timer);controller.abort();};
 },[category,kind,verification,query,page,refresh]);
 useEffect(()=>{setPicked(null);setResponse("");setRevealed(false);},[active,refresh]);
 async function save(payload:Record<string,unknown>){
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/question-bank",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   const data=await res.json();if(!res.ok)throw Error(data.error||"저장 실패");
   setRefresh(n=>n+1);setNotice("저장했습니다.");return data.id as string;
  }catch(e){setError(e instanceof Error?e.message:"저장 실패");return null;}
  finally{setBusy(false);}
 }
 function openDraft(q?:Question){
  setDraft(q?{...q,choices:[...q.choices],tags:[...q.tags]}:blank(category||categories[0]?.id||""));
  setTagText(q?.tags.join(", ")||"");setCategoryForm(null);setError("");setNotice("");
 }
 async function submitQuestion(e:FormEvent){
  e.preventDefault();if(!draft||busy)return;
  const id=await save({...draft,action:"question_save",tags:tagText.split(",").map(t=>t.trim()).filter(Boolean)});
  if(id){setDraft(null);setCategory(draft.category_id);setKind("");setVerification("");setQuery("");setPage(1);setActive(id);}
 }
 async function submitCategory(e:FormEvent){
  e.preventDefault();if(busy)return;
  const id=await save(categoryForm==="rename"?{action:"category_rename",id:category,name:categoryName}:{action:"category_add",name:categoryName,parent_id:parent||null});
  if(id){setCategory(id);setPage(1);setCategoryForm(null);}
 }
 function changeKind(value:Kind){
  setDraft(d=>d?{...d,kind:value,choices:value==="true_false"?["True","False"]:value==="multiple_choice"?["","","",""]:[],correct_index:null,answer:""}:d);
 }
 function selectCategory(id:string){setCategory(id);setPage(1);}
 return <main className={s.main}>
  <header className={s.header}><Link href="/" className={s.brand}>WINGLET / OS</Link><Link href="/module/knowledge">항공 지식</Link></header>
  <div className={s.heading}><div><p className={s.eyebrow}>KNOWLEDGE / PRACTICE</p><h1>Question Bank</h1><p>분야별 문제를 축적하고 정답과 근거를 확인하세요.</p></div><button type="button" className={s.primary} onClick={()=>openDraft()} disabled={!categories.length||busy}>+ 문제 추가</button></div>
  <div aria-live="polite">{error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p className={s.notice}>{notice}</p>}</div>
  <div className={s.layout}>
   <aside className={s.sidebar}>
    <div className={s.sectionHead}><h2>카테고리</h2><button type="button" onClick={()=>{setCategoryForm("add");setCategoryName("");setParent(category);setDraft(null);}}>+ 추가</button></div>
    <button type="button" className={category===""?s.selected:""} onClick={()=>selectCategory("")}>전체 문제</button>
    <div className={s.tree}>{categories.map(c=><button key={c.id} type="button" className={category===c.id?s.selected:""} style={{paddingInlineStart:12+Math.min(c.path.split(" / ").length-1,8)*13}} onClick={()=>selectCategory(c.id)} title={c.path}>{c.name}</button>)}</div>
    {category&&<button type="button" onClick={()=>{setCategoryForm("rename");setCategoryName(categories.find(c=>c.id===category)?.name||"");setDraft(null);}}>카테고리 이름 변경</button>}
   </aside>
   <section className={s.workspace}>
    {categoryForm&&<form className={s.panel} onSubmit={submitCategory}>
     <h2>{categoryForm==="add"?"카테고리 추가":"카테고리 이름 변경"}</h2>
     {categoryForm==="add"&&<label>상위 카테고리<select value={parent} onChange={e=>setParent(e.target.value)}><option value="">최상위 카테고리</option>{categories.map(c=><option key={c.id} value={c.id}>{c.path}</option>)}</select></label>}
     <label>이름<input required maxLength={100} value={categoryName} onChange={e=>setCategoryName(e.target.value)}/></label>
     <div className={s.actions}><button className={s.primary} disabled={busy}>저장</button><button type="button" onClick={()=>setCategoryForm(null)}>취소</button></div>
    </form>}
    {draft?<form className={s.panel} onSubmit={submitQuestion}>
     <h2>{draft.id?"문제 수정":"문제 추가"}</h2>
     <div className={s.fields}><label>카테고리<select required value={draft.category_id} onChange={e=>setDraft({...draft,category_id:e.target.value})}><option value="">선택</option>{categories.map(c=><option key={c.id} value={c.id}>{c.path}</option>)}</select></label>
      <label>문제 유형<select value={draft.kind} onChange={e=>changeKind(e.target.value as Kind)}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
     <label>문제<textarea rows={4} required maxLength={12000} value={draft.prompt} onChange={e=>setDraft({...draft,prompt:e.target.value})}/></label>
     {choiceKind(draft.kind)?<fieldset><legend>선지 및 정답 선택</legend>{draft.choices.map((c,i)=><div className={s.optionEditor} key={i}>
       <input type="radio" name="correct" aria-label={String(i+1)+"번 정답"} checked={draft.correct_index===i} onChange={()=>setDraft({...draft,correct_index:i})} required/>
       <input aria-label={String(i+1)+"번 선지"} required maxLength={2000} readOnly={draft.kind==="true_false"} value={c} onChange={e=>setDraft({...draft,choices:draft.choices.map((v,j)=>j===i?e.target.value:v)})}/>
       {draft.kind==="multiple_choice"&&draft.choices.length>2&&<button type="button" onClick={()=>setDraft({...draft,choices:draft.choices.filter((_,j)=>j!==i),correct_index:draft.correct_index===i?null:draft.correct_index!==null&&draft.correct_index>i?draft.correct_index-1:draft.correct_index})}>삭제</button>}
      </div>)}{draft.kind==="multiple_choice"&&draft.choices.length<10&&<button type="button" onClick={()=>setDraft({...draft,choices:[...draft.choices,""]})}>+ 선지</button>}</fieldset>:<label>모범 답안<textarea required rows={5} maxLength={16000} value={draft.answer} onChange={e=>setDraft({...draft,answer:e.target.value})}/></label>}
     <label>해설<textarea rows={4} maxLength={16000} value={draft.explanation} onChange={e=>setDraft({...draft,explanation:e.target.value})}/></label>
     <label>태그 (쉼표로 구분)<input value={tagText} onChange={e=>setTagText(e.target.value)} placeholder="A321, 2026B, PCPT, DAY 1"/></label>
     <label>출처 (문서명 · 조항 · PDF 페이지 등)<textarea rows={2} maxLength={2000} required={draft.verification==="verified"} value={draft.source} onChange={e=>setDraft({...draft,source:e.target.value})}/></label>
     <div className={s.fields}><label>개정일 / 버전<input maxLength={200} value={draft.source_revision} onChange={e=>setDraft({...draft,source_revision:e.target.value})}/></label><label>검증 상태<select value={draft.verification} onChange={e=>setDraft({...draft,verification:e.target.value as Verification})}>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
     <p className={s.muted}>공식 정답 또는 최신 매뉴얼과 대조한 경우에만 검증 완료로 지정하세요. AI 생성 답안은 기본 미검증입니다.</p>
     <div className={s.actions}><button className={s.primary} disabled={busy}>저장</button><button type="button" onClick={()=>setDraft(null)}>취소</button></div>
    </form>:<>
     <div className={s.filters}><input aria-label="문제 검색" type="search" placeholder="문제, 정답, 태그, 출처 검색" maxLength={200} value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/>
      <select aria-label="문제 유형" value={kind} onChange={e=>{setKind(e.target.value);setPage(1);}}><option value="">모든 유형</option>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      <select aria-label="검증 상태" value={verification} onChange={e=>{setVerification(e.target.value);setPage(1);}}><option value="">모든 상태</option>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
     <p className={s.muted}>{category?path(category):"전체 문제"} · 하위 분류 포함</p>
     <div className={s.study}>
      <div className={s.questionList}>{loading?<p role="status">불러오는 중…</p>:questions.length?questions.map(q=><button key={q.id} type="button" className={q.id===active?s.selected:""} onClick={()=>setActive(q.id)}><small>{kinds[q.kind]} · {states[q.verification]}</small><span>{q.prompt}</span><small>{path(q.category_id)}</small></button>):<p>등록된 문제가 없습니다.</p>}
       <div className={s.actions}><button type="button" disabled={page===1||loading} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page}</span><button type="button" disabled={!more||loading} onClick={()=>setPage(p=>p+1)}>다음</button></div>
      </div>
      {current&&!loading&&<article className={s.panel}>
       <div className={s.sectionHead}><small>{kinds[current.kind]} · {states[current.verification]}</small><button type="button" onClick={()=>openDraft(current)}>수정</button></div>
       {current.verification!=="verified"&&<p className={s.warning}>정답 근거가 검증되지 않았거나 재확인이 필요합니다.</p>}
       <h2 className={s.prompt}>{current.prompt}</h2>
       {choiceKind(current.kind)?<div className={s.options}>{current.choices.map((c,i)=><button type="button" key={i} disabled={revealed} className={revealed&&i===current.correct_index?s.correct:revealed&&i===picked?s.wrong:i===picked?s.selected:""} onClick={()=>setPicked(i)}>{i+1}. {c}</button>)}</div>:<label>나의 답변<textarea rows={5} value={response} disabled={revealed} onChange={e=>setResponse(e.target.value)} placeholder="기억나는 내용을 작성하세요."/></label>}
       {!revealed?<button type="button" className={s.primary} disabled={choiceKind(current.kind)?picked===null:false} onClick={()=>setRevealed(true)}>정답 확인</button>:<>
        <div className={s.solution}><strong>{choiceKind(current.kind)?picked===current.correct_index?"정답":"오답 · 등록 정답 확인":"모범 답안과 비교"}</strong><p>{choiceKind(current.kind)?current.choices[current.correct_index??0]:current.answer}</p>{current.explanation&&<><h3>해설</h3><p>{current.explanation}</p></>}<h3>출처</h3><p>{current.source||"등록되지 않음"}</p>{current.source_revision&&<small>{current.source_revision}</small>}</div>
        <div className={s.actions}><button type="button" onClick={()=>{setPicked(null);setResponse("");setRevealed(false);}}>다시 풀기</button><button type="button" disabled={questions.findIndex(q=>q.id===active)===questions.length-1} onClick={()=>setActive(questions[questions.findIndex(q=>q.id===active)+1].id)}>다음 문제</button></div>
       </>}
       <div className={s.tags}>{current.tags.map(t=><button type="button" key={t} onClick={()=>{setQuery(t);setPage(1);}}>{t}</button>)}</div>
      </article>}
     </div>
    </>}
   </section>
  </div>
 </main>;
}
