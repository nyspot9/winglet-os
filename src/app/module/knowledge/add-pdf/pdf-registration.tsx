"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import styles from "./register.module.css";

type StoredFile = { key: string; modifiedAt: string | null };
type Registered = { key: string; title: string; url: string; queued: boolean };

const endpoint = "/api/training/register";
const bucket = "https://dash.cloudflare.com/?to=/:account/r2/overview";

export default function PdfRegistration({ categories, initialCategory }: { categories: string[]; initialCategory: string }) {
  const [refresh, setRefresh] = useState(0);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [category, setCategory] = useState(initialCategory);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Registered[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadFiles() {
      setLoading(true);
      setListError("");
      const collected = new Map<string, StoredFile>();
      let cursor: string | null = null;
      try {
        do {
          const params = new URLSearchParams();
          if (cursor) params.set("cursor", cursor);
          const result = await fetch(endpoint + "?" + params, { cache: "no-store", signal });
          const data = await result.json();
          if (!result.ok) throw new Error(data.error || "파일 목록을 불러오지 못했습니다.");
          for (const file of data.files as StoredFile[]) collected.set(file.key, file);
          cursor = data.cursor;
        } while (cursor && !signal.aborted);
        if (signal.aborted) return;

        setFiles([...collected.values()].sort((first, second) =>
          (second.modifiedAt ?? "").localeCompare(first.modifiedAt ?? "") || first.key.localeCompare(second.key),
        ));
        setSelected(current => current.filter(key => collected.has(key)));
      } catch (error) {
        if (!signal.aborted) setListError(error instanceof Error ? error.message : "파일 목록을 불러오지 못했습니다.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void loadFiles();
    return () => controller.abort();
  }, [refresh]);

  function titleFor(key: string) {
    return titles[key] ?? (key.split("/").pop() || key).replace(/\.pdf$/i, "").slice(0, 180);
  }

  const valid = selected.length > 0 && selected.every(key =>
    titleFor(key).trim() && (overrides[key]?.trim() || category.trim())
  );

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || saving || loading) return;
    setSaving(true);
    setErrors({});
    try {
      for (const key of selected) {
        const title = titleFor(key).trim();
        try {
          const result = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key, title, category: overrides[key]?.trim() || category.trim() }),
          });
          const data = await result.json();
          if (!result.ok) throw new Error(data.error || "등록에 실패했습니다.");
          setDone(current => [...current, { key, title, url: data.url, queued: data.queued }]);
          setFiles(current => current.filter(file => file.key !== key));
          setSelected(current => current.filter(item => item !== key));
        } catch (error) {
          setErrors(current => ({ ...current, [key]: error instanceof Error ? error.message : "등록에 실패했습니다." }));
        }
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.card}>
      <div className={styles.fileActions}>
        <a href={bucket} target="_blank" rel="noreferrer">Cloudflare에서 PDF 올리기 ↗</a>
        <button type="button" disabled={loading || saving} onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>목록 새로고침</button>
      </div>
      {listError && <p role="alert" className={styles.error}>{listError}</p>}
      <form className={styles.fields} onSubmit={register}>
        <label htmlFor="pdf-category">공통 카테고리</label>
        <input id="pdf-category" list="pdf-categories" disabled={saving} value={category} maxLength={100} onChange={event => setCategory(event.target.value)} />
        <datalist id="pdf-categories">{categories.map(value => <option key={value} value={value} />)}</datalist>
        {loading ? <p>파일 목록 불러오는 중…</p> : files.length > 0 ? (
          <label><input type="checkbox" style={checkStyle} disabled={saving} checked={selected.length === files.length}
            onChange={event => setSelected(event.target.checked ? files.map(file => file.key) : [])} /> 전체 선택 ({files.length})</label>
        ) : !listError && <p>미등록 PDF가 없습니다.</p>}
        {files.map(file => {
          const key = file.key;
          const checked = selected.includes(key);
          return (
            <fieldset key={key} disabled={loading || saving} style={{ minWidth: 0, margin: 0, padding: 10, border: "1px solid #dce5eb", borderRadius: 6 }}>
              <label style={{ overflowWrap: "anywhere" }}><input type="checkbox" style={checkStyle} checked={checked}
                onChange={() => setSelected(current => checked ? current.filter(item => item !== key) : [...current, key])} /> {key}</label>
              {checked && <div className={styles.fields}>
                <label>문서 제목<input required maxLength={180} value={titleFor(key)}
                  onChange={event => setTitles({ ...titles, [key]: event.target.value })} /></label>
                <label>개별 카테고리<input list="pdf-categories" maxLength={100} placeholder={category || "공통 카테고리 사용"} value={overrides[key] ?? ""}
                  onChange={event => setOverrides({ ...overrides, [key]: event.target.value })} /></label>
              </div>}
              {errors[key] && <p role="alert" className={styles.error}>{errors[key]}</p>}
            </fieldset>
          );
        })}
        <button className={styles.primary} type="submit" disabled={!valid || saving || loading}>
          {saving ? "등록 중…" : "선택한 PDF " + selected.length + "개 등록"}
        </button>
      </form>
      {done.length > 0 && <div aria-live="polite">
        <h2>등록 완료 ({done.length})</h2>
        {done.map(file => <p key={file.key}><Link href={file.url}>{file.title}</Link> · {file.queued ? "본문 색인 대기 중" : "수동 색인 가능"}</p>)}
      </div>}
    </section>
  );
}

const checkStyle = { width: 18, minHeight: 0, height: 18, verticalAlign: "middle" } as const;
