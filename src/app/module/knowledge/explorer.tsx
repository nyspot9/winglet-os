"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CategoryDialog, { type CategoryAction } from "./category-dialog";
import {KnowledgeReader} from "./knowledge-reader";
import type {KnowledgeBlock} from "@/lib/knowledge/blocks";
import s from "./knowledge.module.css";
import q from "./questions/questions.module.css";
import TrainingPanel, { type TrainingPdf } from "./training-panel";

type Document = {id:string;title:string;category:string;url:string;snippet?:string};
type Article = {blocks?:KnowledgeBlock[];text?:string|null;source?:string;
 warning?:string;incomplete?:boolean;error?:string;message?:string;blockCount?:number;refreshedAt?:string};

function notionId(url:string) {
 const match=url.replace(/-/g,"").match(/([0-9a-f]{32})(?:\?|$)/i);
 return match?.[1].replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,"$1-$2-$3-$4-$5") || "";
}
export default function Explorer({docs,pdfs}:{docs:Document[];pdfs:Record<string,TrainingPdf>}) {
 const router=useRouter();
 const [categoryAction,setCategoryAction]=useState<CategoryAction|null>(null);
 const [categoryNotice,setCategoryNotice]=useState("");
 const [query,setQuery]=useState("");
 const [category,setCategory]=useState("All");
 const [selected,setSelected]=useState<string|null>(null);
 const [indexDocs,setIndexDocs]=useState<Document[]>([]);
 const [article,setArticle]=useState<Article|null>(null);
 const [articleUrl,setArticleUrl]=useState("");
 const [reading,setReading]=useState(false);
 const [loading,setLoading]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const imageRefreshUsed=useRef<string|null>(null);

 const categories=useMemo(()=>[...new Set(docs.map(d=>d.category))],[docs]);
 const local=useMemo(()=>docs.filter(d=>
   (category==="All"||d.category===category) &&
   (!query.trim()||(d.title+" "+d.category).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
 ),[docs,category,query]);
 useEffect(()=>{
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const params=new URLSearchParams({q:query.trim(),category:category==="All"?"":category,limit:"100"});
    const response=await fetch("/api/knowledge?"+params.toString(),{cache:"no-store",signal:controller.signal});
    if(!response.ok) return;
    const json=await response.json();
    if(!controller.signal.aborted)setIndexDocs(json.documents||[]);
   }catch{}
  },250);
  return()=>{controller.abort();clearTimeout(timer)};
 },[query,category]);
 const matches=useMemo(()=>{
  if(!query.trim())return local;
  const seen=new Set<string>();const all:Document[]=[];
  for(const d of [...indexDocs,...local]){
   const id=notionId(d.url)||d.id;
   if(seen.has(id))continue;
   seen.add(id);all.push(d);
  }
  return all;
 },[local,indexDocs,query]);
 const active=matches.find(d=>d.url===selected)||matches[0];
 const pdf=active ? pdfs[notionId(active.url)] ?? pdfs[active.id] : undefined;
 const training=active && (pdf || /전환교육.*R2/i.test(active.category));
 const currentArticle=articleUrl===active?.url ? article : null;
 const activeId=active ? notionId(active.url)||active.id : "";
 const moveCategory=active && /^[0-9a-f-]{36}$/i.test(activeId)
  ? () => setCategoryAction({action:"move",id:activeId,title:active.title,from:active.category,url:active.url}) : undefined;
 function categorySaved(target:string,count:number){
  if(!categoryAction) return;
  setSelected(categoryAction.action==="move"?categoryAction.url:null);
  setCategory(target);
  setQuery("");
  setIndexDocs([]);
  setCategoryNotice(categoryAction.action==="move" ? target+"로 옮겼습니다." : `${count}개 문서를 ${target}로 옮겼습니다.`);
  setCategoryAction(null);
  router.refresh();
 }
 useEffect(()=>{
  imageRefreshUsed.current=null;
  setRefresh(0);
  setReading(false);
 },[active?.url]);
 useEffect(()=>{
  if(!active){setArticle(null);setLoading(false);return;}
  setArticleUrl(active.url);
  if(active.url.startsWith("/module/knowledge/pdf/")){setArticle({});setLoading(false);return;}
  const id=notionId(active.url);
  if(!id){setArticle({message:"문서 ID를 확인할 수 없습니다."});setLoading(false);return;}
  const controller=new AbortController();
  setLoading(true);
  setArticle(null);
  fetch("/api/knowledge/"+id+(refresh?"?refresh="+refresh:""),{cache:"no-store",signal:controller.signal})
    .then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.message||d.error||"문서 조회 실패");return d})
    .then(d=>{if(!controller.signal.aborted)setArticle(d)})
    .catch(e=>{if(!controller.signal.aborted)setArticle({error:String(e)})})
    .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[active?.url,refresh]);
 const reload=()=>setRefresh(n=>n+1);
 const onImageError=()=>{
  const id=active?.url;
  if(id&&imageRefreshUsed.current!==id){
   imageRefreshUsed.current=id;
   setRefresh(n=>n+1);
  }
 };
 return <main className={s.main}>
  <header className={s.top} inert={reading}>
   <Link href="/" className={s.brand}>WINGLET <small>/ OS</small></Link>
   <h1>항공 지식</h1>
   <Link className={s.addPdf} href={category==="All" ? "/module/knowledge/add-pdf" : "/module/knowledge/add-pdf?category="+encodeURIComponent(category)}>+ PDF 추가</Link>
   <Link href="/">홈</Link>
  </header>
  <nav className={q.tabs} aria-label="항공 지식 메뉴" inert={reading}><Link href="/module/knowledge" aria-current="page">Documents</Link><Link href="/module/knowledge/questions">Questions</Link></nav>
  <div className={s.columns}>
   <section className={s.titles} aria-label="문서 목록" inert={reading}>
    <div className={s.filters}>
     <label htmlFor="knowledge-category">카테고리</label>
     <select id="knowledge-category" value={category} onChange={e=>{setCategory(e.target.value);setSelected(null)}}>
      <option value="All">전체 자료</option>
      {categories.map(c=><option key={c}>{c}</option>)}
     </select>
     {category!=="All"&&<button className={s.removeCategory} type="button"
      onClick={()=>setCategoryAction({action:"remove",from:category})}>카테고리 삭제</button>}
     <input type="search" aria-label="문서 검색" placeholder="제목이나 본문 검색" value={query}
       onChange={e=>{setQuery(e.target.value);setSelected(null)}}/>
    </div>
    {categoryNotice&&<p className={s.categoryNotice} role="status">{categoryNotice}</p>}
    <h2>문서 <span>{matches.length}</span></h2>
    <div className={s.scroll}>
     {matches.map(d=><button key={d.id} type="button" aria-current={active?.url===d.url?true:undefined}
       className={active?.url===d.url?s.active:""} onClick={()=>setSelected(d.url)}>
       <span>{category.includes("A321neo")?d.title.replace(/^A321neo\s*·\s*/i,""):d.title}
        {category==="All"&&<small>{d.category}</small>}
        {query&&d.snippet&&<small>{d.snippet.slice(0,145)}</small>}
       </span><b aria-hidden="true">›</b>
     </button>)}
     {!matches.length&&<p>검색 결과가 없습니다.</p>}
    </div>
   </section>
   {active&&(training?
    <TrainingPanel key={active.url} title={active.title} notionUrl={active.url.startsWith("/module/knowledge/pdf/") ? null : active.url}
     pdf={pdf} article={currentArticle} loading={loading||!currentArticle}
     onRefresh={reload} onReadingChange={setReading} onMoveCategory={moveCategory}/>
   :<article className={s.article} aria-label="선택한 문서">
    <h2>{active.title}</h2>
    <div className={s.documentActions}>
     <a href={active.url} target="_blank" rel="noreferrer">Notion에서 열기 ↗</a>
     <button type="button" onClick={reload} disabled={loading}>새로고침</button>
     {moveCategory&&<button type="button" onClick={moveCategory}>카테고리 변경</button>}
    </div>
    {loading||!currentArticle?<p role="status">문서를 불러오는 중…</p>:
     currentArticle.blocks?.length?<KnowledgeReader key={active.url+"-"+refresh} blocks={currentArticle.blocks}
      notionUrl={active.url} incomplete={currentArticle.incomplete} onRefresh={onImageError}/>:
     currentArticle.text?<div className={s.plainText}>{currentArticle.text}</div>:
     <p>{currentArticle.error||currentArticle.warning||currentArticle.message||"표시할 본문이 없습니다."}</p>}
    {currentArticle?.source==="cached"&&<p>Notion 연결이 일시적으로 불가하여 저장된 텍스트를 표시하고 있습니다.</p>}
   </article>)}
  </div>
  {categoryAction&&<CategoryDialog item={categoryAction} categories={categories}
   onCancel={()=>setCategoryAction(null)} onSaved={categorySaved}/>}
 </main>;
}
