"use client";

import { useRef, useState } from "react";

type Props = { id: string };
type StoredPage = { page_number: number; text_length: number; total_pages: number };
type TextPage = { page_number: number; page_text: string };

export default function AiPageIndex({ id }: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("원본 PDF의 텍스트를 페이지별로 저장합니다. 이미지·계통도는 원본에서 확인해야 합니다.");
  const stop = useRef(false);
  const base = "/api/training/" + encodeURIComponent(id);

  async function index(force = false) {
    if (busy) return;
    stop.current = false;
    setBusy(true);
    let dispose: (() => Promise<void>) | undefined;
    try {
      const pdfjs = await import("pdfjs-dist");
      const assets = "/pdfjs/" + pdfjs.version + "/";
      pdfjs.GlobalWorkerOptions.workerSrc = assets + "pdf.worker.min.mjs";
      const task = pdfjs.getDocument({
        url: base + "/pdf?mode=stream",
        disableStream: true,
        disableAutoFetch: true,
        rangeChunkSize: 256 * 1024,
        cMapUrl: assets + "cmaps/",
        cMapPacked: true,
        standardFontDataUrl: assets + "standard_fonts/",
        wasmUrl: assets + "wasm/",
      });
      dispose = () => task.destroy();
      const pdf = await task.promise;
      const existing = await fetch(base + "/pages", { cache: "no-store" });
      if (!existing.ok) throw new Error("색인 API 또는 DB 연결을 확인하세요.");
      const previous = await existing.json() as { pages: StoredPage[] };
      const complete = new Set(force ? [] : previous.pages.filter(p => p.total_pages === pdf.numPages).map(p => p.page_number));
      let saved = complete.size;
      let empty = force ? 0 : previous.pages.filter(p => complete.has(p.page_number) && p.text_length === 0).length;
      let batch: TextPage[] = [];
      async function flush() {
        if (!batch.length) return;
        const result = await fetch(base + "/pages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ total_pages: pdf.numPages, pages: batch }),
        });
        if (!result.ok) throw new Error("페이지 저장 실패 (HTTP " + result.status + ")");
        saved += batch.length;
        batch = [];
        setStatus(saved + " / " + pdf.numPages + "쪽 저장 · 텍스트 없는 페이지 " + empty + "쪽");
      }
      setStatus(saved + " / " + pdf.numPages + "쪽 저장");
      for (let number = 1; number <= pdf.numPages; number++) {
        if (stop.current) break;
        if (complete.has(number)) continue;
        const page = await pdf.getPage(number);
        try {
          const content = await page.getTextContent();
          const text = content.items.map(item =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""
          ).join("").trim();
          if (text.length > 60000) throw new Error(number + "쪽 텍스트가 저장 한도를 초과했습니다.");
          if (!text) empty++;
          batch.push({ page_number: number, page_text: text });
          if (batch.length >= 5) await flush();
        } finally {
          page.cleanup();
        }
      }
      await flush();
      setStatus((stop.current ? "중지 · 다음 실행에서 이어서 진행 · " : "텍스트 색인 완료 · ") +
        saved + " / " + pdf.numPages + "쪽 · 텍스트 없는 페이지 " + empty + "쪽");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "색인 실패");
    } finally {
      if (dispose) await dispose().catch(() => {});
      setBusy(false);
    }
  }

  return (
    <section aria-label="AI 본문 색인" style={{ padding: "12px", borderBottom: "1px solid currentColor" }}>
      <strong>AI 본문 색인</strong>
      <p role="status" aria-live="polite">{status}</p>
      <button type="button" disabled={busy} onClick={() => void index()}>본문 색인 시작 / 이어서</button>{" "}
      <button type="button" disabled={busy} onClick={() => void index(true)}>전체 다시 색인</button>{" "}
      {busy && <button type="button" onClick={() => { stop.current = true; }}>중지</button>}
    </section>
  );
}
