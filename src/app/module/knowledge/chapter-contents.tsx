import styles from "./pdf/[id]/reader.module.css";

export type Chapter = {
  title: string;
  page: number;
  groups: { title: string; items: [number, string][] }[];
};

type Props = {
  chapters: Chapter[];
  page: number | null;
  onPage: (page: number) => void;
  hidden?: boolean;
};

export default function ChapterContents({ chapters, page, onPage, hidden }: Props) {
  function pageLink(number: number, label: string) {
    return (
      <button type="button" onClick={() => onPage(number)} aria-current={page === number ? "page" : undefined}>
        <span>{label}</span><span>{number}쪽</span>
      </button>
    );
  }

  return (
    <div className={styles.chapterContents} hidden={hidden}>
      {chapters.map(chapter => chapter.groups.length === 0 ? (
        <div key={`${chapter.title}-${chapter.page}`}>{pageLink(chapter.page, chapter.title)}</div>
      ) : (
        <details key={`${chapter.title}-${chapter.page}`} open={chapter.page === 1 || undefined}>
          <summary>{chapter.title}<span>{chapter.page}쪽</span></summary>
          {pageLink(chapter.page, "이 장의 첫 페이지")}
          {chapter.groups.map(group => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              {group.items.map(([number, label]) => (
                <div key={`${number}-${label}`}>{pageLink(number, label)}</div>
              ))}
            </section>
          ))}
        </details>
      ))}
    </div>
  );
}
