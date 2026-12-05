"use client";

import { useMemo, useState } from "react";
import type { KnowledgeBlock } from "@/lib/knowledge/blocks";
import PdfDocument from "./pdf/[id]/pdf-document";
import s from "./knowledge.module.css";

type Chapter = {
  title: string;
  page: number;
  groups: { title: string; items: [number, string][] }[];
};

export type TrainingPdf = { id: string; toc: Chapter[]; pageCount: number | null };

type Article = { blocks?: KnowledgeBlock[]; text?: string | null; error?: string; message?: string };
type Topic = { title: string; pages: number[] };
type Props = {
  title: string;
  notionUrl: string;
  pdf?: TrainingPdf;
  article: Article | null;
  loading: boolean;
  onRefresh: () => void;
  onReadingChange: (reading: boolean) => void;
};

function blockText(blocks: KnowledgeBlock[]): string[] {
  return blocks.flatMap(block => [
    (block.rich ?? []).map(fragment => fragment.text).join(""),
    ...blockText(block.children ?? []),
  ]);
}

function readIndex(article: Article | null) {
  const lines = [article?.text ?? "", ...blockText(article?.blocks ?? [])].join("\n").split(/\r?\n/);
  const topics = new Map<string, Topic>();
  let source = "";
  let count: number | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    const file = line.match(/^출처\s*\d*\.?\s*(.+?\.pdf)(?:\s*\((\d+)\s*쪽\))?$/i);
    if (file) {
      source = file[1];
      count = file[2] ? Number(file[2]) : null;
    }
    const row = line.match(/^(.+?)\s*·\s*p\.\s*(\d+(?:\s*,\s*\d+)*)\s*$/i);
    if (!row) continue;
    const label = row[1].trim();
    const translated = label.match(/^(.+?)\s*\((.+)\)$/);
    const title = translated && translated[1].trim().toLowerCase() === translated[2].trim().toLowerCase()
      ? translated[1].trim() : label;
    if (!topics.has(title)) {
      topics.set(title, { title, pages: [...new Set(row[2].split(",").map(Number))].filter(n => n > 0) });
    }
  }
  return { topics: [...topics.values()], source, count };
}

export default function TrainingPanel({ title, notionUrl, pdf, article, loading, onRefresh, onReadingChange }: Props) {
  const { topics, source, count } = useMemo(() => readIndex(article), [article]);
  const [page, setPage] = useState(1);
  const [mounted, setMounted] = useState(false);
  const [reading, setReading] = useState(false);
  const [showTopics, setShowTopics] = useState(false);
  const total = pdf?.pageCount ?? count;
  const pdfUrl = pdf ? "/api/training/" + encodeURIComponent(pdf.id) + "/pdf" : null;

  function open(number: number) {
    if (!pdf) return;
    setPage(number);
    setMounted(true);
    setReading(true);
    onReadingChange(true);
  }

  function close() {
    setReading(false);
    onReadingChange(false);
  }

  function pageChip(number: number) {
    if (!pdf || (total && number > total)) return <span key={number} className={s.pageChip}>{number}</span>;
    return <button key={number} type="button" className={s.pageChip}
      aria-label={number + "쪽 열기"} aria-current={reading && page === number ? "page" : undefined}
      onClick={() => open(number)}>{number}</button>;
  }

  const chapters = pdf?.toc ?? [];
  const hasIndex = topics.length > 0 || chapters.length > 0;

  return (
    <article className={s.training} data-reading={reading} aria-label="선택한 교육 문서">
      <header className={s.documentHeader}>
        {reading && <button type="button" className={s.back} onClick={close}>‹ 자료 목록</button>}
        <h2>{title}</h2>
        {!reading && pdf && <button type="button" className={s.primary} onClick={() => open(page)}>
          PDF 보기{total ? " · " + total + "쪽" : ""}
        </button>}
        {!reading && !pdf && <span className={s.unlinked}>원본 PDF 미연결</span>}
        <details className={s.options}>
          <summary aria-label="문서 옵션">⋯</summary>
          <div>
            <a href={notionUrl} target="_blank" rel="noreferrer">Notion에서 열기 ↗</a>
            <button type="button" onClick={onRefresh} disabled={loading}>문서 새로고침</button>
            {source && <small>{source}</small>}
          </div>
        </details>
      </header>
      <div className={s.readingArea}>
        {mounted && pdfUrl && <div className={s.pdfPane} hidden={!reading}>
          <PdfDocument title={title} source={pdfUrl + "?mode=stream"} original={pdfUrl + "#page=" + page}
            page={page} open={reading} onPageChange={setPage}/>
        </div>}
        <aside className={s.index} aria-label="문서 탐색">
          {chapters.length > 0 && topics.length > 0 ? (
            <div className={s.indexSwitch} role="group" aria-label="문서 탐색 방식">
              <button type="button" aria-pressed={!showTopics} onClick={() => setShowTopics(false)}>목차</button>
              <button type="button" aria-pressed={showTopics} onClick={() => setShowTopics(true)}>주제별 페이지</button>
            </div>
          ) : <h3>{chapters.length ? "목차" : topics.length ? "주제별 페이지" : "목차"}</h3>}
          {chapters.length > 0 && <div className={s.chapterList} hidden={showTopics && topics.length > 0}>
            {chapters.map(chapter => chapter.groups.length === 0 ? (
              <button key={chapter.title + chapter.page} type="button" className={s.chapterLink}
                aria-current={reading && page === chapter.page ? "page" : undefined}
                onClick={() => open(chapter.page)}>
                <span>{chapter.title}</span><span>{chapter.page}쪽</span>
              </button>
            ) : (
              <details className={s.chapter} key={chapter.title + chapter.page}>
                <summary><span>{chapter.title}</span><span>{chapter.page}쪽</span></summary>
                <div className={s.topic}><span>장 시작</span>{pageChip(chapter.page)}</div>
                {chapter.groups.map(group => <section key={group.title}>
                  <h4>{group.title}</h4>
                  {group.items.map(([number, label]) => <div className={s.topic} key={number + label}>
                    <span>{label}</span>{pageChip(number)}
                  </div>)}
                </section>)}
              </details>
            ))}
          </div>}
          <div hidden={chapters.length > 0 && !showTopics}>
            {topics.map(topic => <div className={s.topic} key={topic.title}>
              <span>{topic.title}</span>
              <div className={s.pageChips}>{topic.pages.map(pageChip)}</div>
            </div>)}
          </div>
          {!hasIndex && <p role="status">{loading ? "목차 불러오는 중…" : article?.error || article?.message || "표시할 목차가 없습니다."}</p>}
        </aside>
      </div>
    </article>
  );
}
