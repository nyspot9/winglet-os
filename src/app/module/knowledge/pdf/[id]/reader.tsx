"use client";
import {useState} from "react";
import Link from "next/link";
type Chapter = {title:string;page:number;groups:{title:string;items:[number,string][]}[]};
export default function Reader({id,title,chapters}:{id:string;title:string;chapters:Chapter[]}) {
 const [page,setPage]=useState(1);
 const jump=(p:number,label:string)=><button type="button" onClick={()=>setPage(p)} aria-current={page===p?"page":undefined}>{label} · {p}쪽</button>;
 return <main className="pdfdesk"><aside><Link href="/module/knowledge">← Knowledge</Link><h1>{title}</h1>
 {chapters.map(c=><details key={c.page} open={c.page===1 || undefined}><summary>{c.title} · {c.page}쪽</summary>
 {c.groups.map(g=><section key={g.title}><h3>{g.title}</h3>{g.items.map(([p,label])=><div key={p}>{jump(p,label)}</div>)}</section>)}</details>)}</aside>
 <iframe key={page} title={title+" 원본 PDF"} src={"/api/training/"+id+"/pdf#page="+page} />
 <style>{".pdfdesk{display:grid;grid-template-columns:minmax(220px,30%) 1fr;height:100dvh;background:white;color:#143049}.pdfdesk aside{overflow:auto;padding:20px}.pdfdesk h1{font-size:1.4rem}.pdfdesk details{padding:8px 0;border-bottom:1px solid #ccd5dc}.pdfdesk summary,.pdfdesk button{cursor:pointer}.pdfdesk button{background:none;color:#175780;text-align:left;border:0;padding:6px}.pdfdesk iframe{width:100%;height:100%;border:0}@media(max-width:700px){.pdfdesk{grid-template-columns:1fr;grid-template-rows:30dvh 70dvh}}"}</style></main>;
}
