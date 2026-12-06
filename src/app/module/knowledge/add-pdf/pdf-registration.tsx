"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import styles from "./register.module.css";

type StoredFile = { key: string; size: number };
type Registered = { id: string; url: string; queued: boolean };

const endpoint = "/api/training/register";
const bucket = "https://dash.cloudflare.com/?to=/:account/r2/overview";

export default function PdfRegistration({ categories, initialCategory }: { categories: string[]; initialCategory: string }) {
  const [prefix, setPrefix] = useState("");
  const [search, setSearch] = useState({ prefix: "", refresh: 0 });
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [done, setDone] = useState<Registered | null>(null);

  async function load(prefix: string, next?: string, signal?: AbortSignal) {
    setLoading(true);
    setListError("");
    try {
      const params = new URLSearchParams({ prefix });
      if (next) params.set("cursor", next);
      const result = await fetch(endpoint + "?" + params, { cache: "no-store", signal });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error || "파일 목록을 불러오지 못했습니다.");
      if (signal?.aborted) return;
      setFiles(previous => next ? [...previous, ...data.files] : data.files);
      setCursor(data.cursor);
    } catch (error) {
      if (!signal?.aborted) setListError(error instanceof Error ? error.message : "파일 목록을 불러오지 못했습니다.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(search.prefix, undefined, controller.signal);
    return () => controller.abort();
  }, [search]);

  function selectFile(next: string) {
    setKey(next);
    setTitle(next.split("/").at(-1)?.replace(/\.pdf$/i, "").slice(0, 180) ?? "");
  }

  function findFiles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFiles([]);
    setCursor(null);
    selectFile("");
    setSearch(previous => ({ prefix: prefix.trim(), refresh: previous.refresh + 1 }));
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!key || !title.trim() || !category.trim() || saving) return;
    setSaving(true);
    setSubmitError("");
    try {
      const result = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, title, category }),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error || "등록에 실패했습니다.");
      setDone(data);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "등록에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  if (done) return (
    <section className={styles.card}>
      <h2>PDF 등록 완료</h2>
      <p>{done.queued ? "본문 색인 대기 중" : "PDF를 연 뒤 AI 본문 색인에서 색인을 시작할 수 있습니다."}</p>
      <Link className={styles.primary} href={done.url}>PDF 열기</Link>
    </section>
  );

  return (
    <section className={styles.card}>
      <p>비공개 저장소에 올린 PDF를 선택하고 지식 자료에 등록하세요.</p>
      <a href={bucket} target="_blank" rel="noreferrer">Cloudflare에서 PDF 올리기 ↗</a>
      <form className={styles.search} onSubmit={findFiles}>
        <label htmlFor="pdf-prefix">폴더 또는 파일 경로 앞부분</label>
        <input id="pdf-prefix" value={prefix} onChange={event => setPrefix(event.target.value)} placeholder="예: A321_Recurrent_Training/" maxLength={1024} />
        <button type="submit" disabled={loading || saving}>파일 목록 새로고침</button>
      </form>
      {listError && <p role="alert" className={styles.error}>{listError}</p>}
      <form className={styles.fields} onSubmit={register}>
        <label htmlFor="pdf-key">저장소 PDF</label>
        <select id="pdf-key" required value={key} disabled={loading || saving} onChange={event => selectFile(event.target.value)}>
          <option value="">{loading ? "파일 목록 불러오는 중…" : files.length ? "PDF 선택" : "이 목록에 미등록 PDF가 없습니다"}</option>
          {files.map(file => <option key={file.key} value={file.key}>{file.key} · {(file.size / 1024 / 1024).toFixed(1)} MB</option>)}
        </select>
        {cursor && <button className={styles.more} type="button" disabled={loading || saving} onClick={() => void load(search.prefix, cursor)}>파일 더 보기</button>}
        <label htmlFor="pdf-title">문서 제목</label>
        <input id="pdf-title" required value={title} maxLength={180} onChange={event => setTitle(event.target.value)} />
        <label htmlFor="pdf-category">카테고리</label>
        <input id="pdf-category" list="pdf-categories" required value={category} maxLength={100} onChange={event => setCategory(event.target.value)} />
        <datalist id="pdf-categories">{categories.map(value => <option key={value} value={value} />)}</datalist>
        {submitError && <p role="alert" className={styles.error}>{submitError}</p>}
        <button className={styles.primary} type="submit" disabled={!key || !title.trim() || !category.trim() || saving || loading}>
          {saving ? "PDF 확인 및 등록 중…" : "등록"}
        </button>
      </form>
    </section>
  );
}
