"use client";

import Link from "next/link";
import { useState } from "react";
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
  const [page, setPage] = useState(initialPage);
  const url = `/api/training/${encodeURIComponent(id)}/pdf#page=${page ?? 1}`;

  function pageLink(number: number, label: string) {
    return (
      <button type="button" onClick={() => setPage(number)} aria-current={page === number ? "page" : undefined}>
        <span>{label}</span><span>{number}쪽</span>
      </button>
    );
  }

  return (
    <main className={styles.desk}>
      <header className={styles.header}>
        <Link href="/module/knowledge">‹ 자료 목록</Link>
        <h1>{title}</h1>
        <button type="button" className={styles.action} onClick={() => setPage(page === null ? 1 : null)}>
          {page === null ? "PDF 보기" : "PDF 닫기"}
        </button>
        <details className={styles.menu}>
          <summary aria-label="문서 옵션">⋯</summary>
          <div>
            <a href={url} target="_blank" rel="noreferrer">PDF 새 탭에서 열기</a>
            {notionUrl && <a href={notionUrl} target="_blank" rel="noreferrer">Notion에서 열기</a>}
          </div>
        </details>
      </header>
      <div className={styles.workspace} data-open={page !== null}>
        {page !== null && <iframe key={page} className={styles.viewer} title={`${title} 원본 PDF`} src={url} />}
        <aside className={styles.contents} aria-labelledby="training-contents">
          <h2 id="training-contents">목차</h2>
          {chapters.map((chapter) => (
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
