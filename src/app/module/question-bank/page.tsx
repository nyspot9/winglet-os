import { redirect, notFound } from "next/navigation";
import { getUser, isAuthConfigured } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import QuestionBank from "./question-bank";
export const dynamic = "force-dynamic";
export default async function Page() {
 if(!isAuthConfigured()) redirect("/sign-in");
 const user=await getUser();
 if(!user) redirect("/sign-in");
 if(!knowledgeAllowed(user)) notFound();
 return <QuestionBank/>;
}
