import "server-only";
import {NOTION_ROOT_ID,notionChildren} from "@/lib/knowledge/notion";
import {knowledgeDb} from "@/lib/knowledge/db";
type Entry={notion_id:string;title:string;category:string;notion_url:string};
export async function discoverKnowledge():Promise<{discovered:number}>{
 const top=await notionChildren(NOTION_ROOT_ID,4);
 const categories=top.filter(b=>b.type==="child_page"&&b.child_page?.title);
 const found=new Map<string,Entry>();
 for(const cat of categories){
   const category=String(cat.child_page.title);
   const children=await notionChildren(cat.id,8);
   found.set(cat.id,{notion_id:cat.id,title:category,category,notion_url:"https://www.notion.so/"+cat.id.replaceAll("-","")});
   for(const b of children){
     if(b.type!=="child_page")continue;
     const title=String(b.child_page?.title||"").trim();if(!title)continue;
     found.set(b.id,{notion_id:b.id,title,category,notion_url:"https://www.notion.so/"+b.id.replaceAll("-","")});
   }
 }
 const rows=[...found.values()];
 if(rows.length){
  const payload=JSON.stringify(rows);
  const sql=knowledgeDb();
  await sql`INSERT INTO public.winglet_knowledge_documents(notion_id,title,category,notion_url,visibility)
    SELECT (r->>'notion_id')::uuid,r->>'title',r->>'category',r->>'notion_url','private'
    FROM jsonb_array_elements(${payload}::jsonb) r
    ON CONFLICT (notion_id) DO UPDATE
    SET title=EXCLUDED.title,
        category=CASE WHEN public.winglet_knowledge_documents.category_override
          THEN public.winglet_knowledge_documents.category ELSE EXCLUDED.category END,
        notion_url=EXCLUDED.notion_url
    WHERE public.winglet_knowledge_documents.title IS DISTINCT FROM EXCLUDED.title
       OR (NOT public.winglet_knowledge_documents.category_override
           AND public.winglet_knowledge_documents.category IS DISTINCT FROM EXCLUDED.category)`;
 }
 return {discovered:rows.length};
}
