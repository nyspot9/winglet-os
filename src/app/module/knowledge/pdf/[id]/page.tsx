import { notFound } from "next/navigation";
import { trainingDocument } from "@/lib/knowledge/r2-training";
import Reader from "./reader";
export const dynamic = "force-dynamic";
export default async function Page({params}:{params:Promise<{id:string}>}) {
 const {id}=await params;
 const doc=await trainingDocument(id);
 if (!doc) notFound();
 return <Reader id={id} title={doc.title} chapters={doc.toc}/>;
}
