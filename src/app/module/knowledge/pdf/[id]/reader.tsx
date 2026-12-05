"use client";

import Link from "next/link";
import { useState } from "react";
import PdfDocument from "./pdf-document";
import AiPageIndex from "./ai-page-index";
import styles from "./reader.module.css";

import ChapterContents, { type Chapter } from "../../chapter-contents";

type Props = {
  id: string;
  title: string;
  chapters: Chapter[];
  initialPage: number | null;
  notionUrl: string | null;
};

export default function Reader({ id, title, chapters, initialPage, notionUrl }: Props) {
  const [open, setOpen] = useState(initialPage !== null);
  const [page, setPage] = useState(initialPage ?? 1);
  const [loaded, setLoaded] = useState(initialPage !== null);
  const [indexOpen, setIndexOpen] = useState(false);

  function showPage(number: number) {
    setPage(number);
    setLoaded(true);
    setOpen(true);
  }
  const url = `/api/training/${encodeURIComponent(id)}/pdf#page=${page ?? 1}`;


  return (
    <main className={styles.desk}>
      <header className={styles.header}>
        <Link href="/module/knowledge">‹ 자료 목록</Link>
        <h1>{title}</h1>
        <button type="button" className={styles.action} onClick={() => open ? setOpen(false) : showPage(page)}>
          {open ? "PDF 닫기" : "PDF 보기"}
        </button>
        <details className={styles.menu}>
          <summary aria-label="문서 옵션">⋯</summary>
          <div>
            <button type="button" onClick={() => setIndexOpen(value => !value)}>{indexOpen ? "AI 본문 색인 닫기" : "AI 본문 색인"}</button>
            <a href={url} target="_blank" rel="noreferrer">PDF 새 탭에서 열기</a>
            {notionUrl && <a href={notionUrl} target="_blank" rel="noreferrer">Notion에서 열기</a>}
          </div>
        </details>
      </header>
      <div className={styles.workspace} data-open={open}>
        {loaded && (
          <PdfDocument
            title={title}
            page={page}
            open={open}
            onPageChange={setPage}
            source={`/api/training/${encodeURIComponent(id)}/pdf?mode=stream`}
            original={url}
          />
        )}
        <aside className={styles.contents} aria-labelledby="training-contents">
          <h2 id="training-contents">목차</h2>
          <div hidden={!indexOpen}><AiPageIndex id={id} /></div>
          <ChapterContents chapters={chapters} page={page} onPage={showPage} />
        </aside>
      </div>
    </main>
  );
}
