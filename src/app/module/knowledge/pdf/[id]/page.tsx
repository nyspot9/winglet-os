import { notFound } from "next/navigation";
import { trainingDocument } from "@/lib/knowledge/r2-training";
import Reader from "./reader";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; page?: string }>;
};

export default async function Page({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const doc = await trainingDocument(id);
  if (!doc) notFound();

  const requestedPage = Number(query.page);
  const initialPage = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : query.view === "contents" ? null : 1;

  return (
    <Reader
      key={`${id}-${initialPage}`}
      id={id}
      title={doc.title}
      chapters={doc.toc}
      initialPage={initialPage}
      notionUrl={typeof doc.notion_url === "string" && doc.notion_url.startsWith("https://") ? doc.notion_url : null}
    />
  );
}
