import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";
import PdfRegistration from "./pdf-registration";
import styles from "./register.module.css";

export const dynamic = "force-dynamic";

export default async function RegisterPdfPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/sign-in");
  if (!knowledgeAllowed(user)) notFound();

  const sql = knowledgeDb();
  const rows = await sql`SELECT DISTINCT category FROM public.winglet_knowledge_documents
    WHERE archived_at IS NULL AND visibility='private' AND category<>'' ORDER BY category`;
  const categories = rows.map(row => String(row.category));
  const { category } = await searchParams;
  const initialCategory = category && categories.includes(category) ? category : "";

  return (
    <main className={styles.main}>
      <Link href="/module/knowledge">‹ 지식 자료</Link>
      <h1>PDF 추가</h1>
      <PdfRegistration categories={categories} initialCategory={initialCategory} />
    </main>
  );
}
