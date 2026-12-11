import {notFound,redirect} from "next/navigation";
import {getUser,isAuthConfigured} from "@/lib/auth/server";
import {knowledgeAllowed} from "@/lib/knowledge/access";
import Company from "./company-client";
export const dynamic="force-dynamic";
export default async function Page(){
 if(!isAuthConfigured())redirect("/sign-in");
 const user=await getUser();if(!user)redirect("/sign-in");if(!knowledgeAllowed(user))notFound();
 const id=(user as {id?:unknown}).id;
 if(typeof id!=="string"||!id)notFound();
 return <Company accountKey={id}/>;
}
