"use client";

import Link from "next/link";
import { useState } from "react";
import PdfDocument from "./pdf-document";
import styles from "./reader.module.css";

type Chapter = {
  title: string;
  page: number;
  groups: { title: string; items: [number, string][] }[];
};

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

  function showPage(number: number) {
    setPage(number);
    setLoaded(true);
    setOpen(true);
  }
  const url = `/api/training/${encodeURIComponent(id)}/pdf#page=${page ?? 1}`;

  function pageLink(number: number, label: string) {
    return (
      <button type="button" onClick={() => showPage(number)} aria-current={page === number ? "page" : undefined}>
        <span>{label}</span><span>{number}쪽</span>
      </button>
    );
  }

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
          {chapters.map((chapter) => chapter.groups.length === 0 ? (
            <div key={`${chapter.title}-${chapter.page}`}>{pageLink(chapter.page, chapter.title)}</div>
          ) : (
            <details key={`${chapter.title}-${chapter.page}`} open={chapter.page === 1 || undefined}>
              <summary>{chapter.title}<span>{chapter.page}쪽</span></summary>
              {pageLink(chapter.page, "이 장의 첫 페이지")}
              {chapter.groups.map((group) => (
                <section key={group.title}>
                  <h3>{group.title}</h3>
                  {group.items.map(([number, label]) => (
                    <div key={`${number}-${label}`}>{pageLink(number, label)}</div>
                  ))}
                </section>
              ))}
            </details>
          ))}
        </aside>
      </div>
    </main>
  );
}
