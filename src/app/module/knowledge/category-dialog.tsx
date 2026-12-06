"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import s from "./knowledge.module.css";

export type CategoryAction =
  | { action: "move"; from: string; id: string; title: string; url: string }
  | { action: "remove"; from: string };

type Props = {
  item: CategoryAction;
  categories: string[];
  onCancel: () => void;
  onSaved: (target: string, count: number) => void;
};

const endpoint = "/api/knowledge/categories";

export default function CategoryDialog({ item, categories, onCancel, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState(item.action === "remove" && item.from !== "미분류" ? "미분류" : "");
  const [count, setCount] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const removing = item.action === "remove";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (!removing) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ category: item.from });
    fetch(endpoint + "?" + params, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "문서 수를 확인하지 못했습니다.");
        if (!controller.signal.aborted) setCount(data.count);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "문서 수를 확인하지 못했습니다.");
      });
    return () => controller.abort();
  }, [removing, item.from]);

  const next = target.trim();
  const canSave = Boolean(next && next !== item.from && !saving && (!removing || (count ?? 0) > 0));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError("");
    const body = item.action === "move"
      ? { action: item.action, id: item.id, from: item.from, to: next }
      : { action: item.action, from: item.from, to: next, expectedCount: count };
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "변경을 저장하지 못했습니다.");
      onSaved(next, result.count);
    } catch (error) {
      setError(error instanceof Error ? error.message : "변경을 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className={s.categoryDialog} aria-labelledby="category-dialog-title"
      onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}>
      <form onSubmit={save}>
        <h2 id="category-dialog-title">{removing ? "카테고리 삭제" : "카테고리 변경"}</h2>
        {item.action === "move" ? <p>{item.title}</p> :
          <p><strong>{item.from}</strong>{count === null ? " 문서 수 확인 중…" :
            count === 0 ? "에 옮길 문서가 없습니다. 목록을 새로고침해 주세요." :
            `의 문서 ${count}개를 아래 카테고리로 옮긴 뒤 기존 카테고리를 목록에서 제거합니다.`}</p>}
        <label htmlFor="category-destination">옮길 카테고리</label>
        <input id="category-destination" name="category" list="category-destinations"
          maxLength={100} required value={target} onChange={event => setTarget(event.target.value)} />
        <datalist id="category-destinations">
          {[...new Set(["미분류", ...categories])].filter(category => category !== item.from)
            .map(category => <option key={category} value={category} />)}
        </datalist>
        {error && <p role="alert" className={s.categoryError}>{error}</p>}
        <div className={s.categoryDialogActions}>
          <button type="button" onClick={onCancel} disabled={saving}>취소</button>
          <button type="submit" className={s.primary} disabled={!canSave}>
            {saving ? "저장 중…" : removing ? "문서 이동 후 삭제" : "카테고리 변경"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
