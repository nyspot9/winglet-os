"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFViewer } from "pdfjs-dist/types/web/pdf_viewer";
import "pdfjs-dist/web/pdf_viewer.css";
import styles from "./reader.module.css";

type Props = {
  title: string;
  source: string;
  original: string;
  page: number;
  open: boolean;
  onPageChange: (page: number) => void;
};

export default function PdfDocument({ title, source, original, page, open, onPageChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<PDFViewer | null>(null);
  const requestedPage = useRef(page);
  const [pageCount, setPageCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    requestedPage.current = page;
    const viewer = viewerRef.current;
    if (open && viewer?.pagesCount && viewer.currentPageNumber !== page) {
      viewer.currentPageNumber = Math.min(page, viewer.pagesCount);
    }
  }, [open, page]);

  useEffect(() => {
    let disposed = false;
    let dispose = () => {};

    async function load() {
      const pdfjs = await import("pdfjs-dist");
      const { EventBus, PDFLinkService, PDFViewer } = await import("pdfjs-dist/web/pdf_viewer.mjs");
      const container = containerRef.current;
      if (disposed || !container) return;

      const assets = "/pdfjs/" + pdfjs.version + "/";
      pdfjs.GlobalWorkerOptions.workerSrc = assets + "pdf.worker.min.mjs";
      const eventBus = new EventBus();
      const linkService = new PDFLinkService({ eventBus });
      const viewer = new PDFViewer({ container, eventBus, linkService });
      const task = pdfjs.getDocument({
        url: source,
        disableStream: true,
        disableAutoFetch: true,
        rangeChunkSize: 256 * 1024,
        cMapUrl: assets + "cmaps/",
        cMapPacked: true,
        standardFontDataUrl: assets + "standard_fonts/",
        wasmUrl: assets + "wasm/",
      });

      eventBus.on("pagesinit", () => {
        if (disposed) return;
        viewer.currentScaleValue = "page-width";
        viewer.currentPageNumber = Math.min(requestedPage.current, viewer.pagesCount);
        viewerRef.current = viewer;
        setPageCount(viewer.pagesCount);
      });
      eventBus.on("pagechanging", ({ pageNumber }: { pageNumber: number }) => {
        if (!disposed && viewerRef.current === viewer) onPageChange(pageNumber);
      });
      dispose = () => {
        viewerRef.current = null;
        viewer.setDocument(null);
        linkService.setDocument(null);
        void task.destroy().catch(() => {});
      };

      const document = await task.promise;
      if (disposed) return;
      linkService.setViewer(viewer);
      linkService.setDocument(document);
      viewer.setDocument(document);
    }

    void load().catch(() => {
      if (!disposed) setFailed(true);
    });

    return () => {
      disposed = true;
      dispose();
    };
  }, [source, onPageChange]);

  return (
    <section className={styles.viewer} hidden={!open} aria-label={title}>
      <div className={styles.pdfToolbar}>
        <button type="button" disabled={page <= 1 || !pageCount} onClick={() => onPageChange(page - 1)}>이전</button>
        <span>{pageCount ? `${Math.min(page, pageCount)} / ${pageCount}쪽` : "PDF"}</span>
        <button type="button" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>다음</button>
        <button type="button" aria-label="축소" disabled={!pageCount} onClick={() => viewerRef.current?.decreaseScale()}>−</button>
        <button type="button" aria-label="확대" disabled={!pageCount} onClick={() => viewerRef.current?.increaseScale()}>+</button>
        <a href={original} target="_blank" rel="noreferrer">원본 PDF 열기</a>
      </div>
      {failed && <p role="alert" className={styles.pdfStatus}>PDF를 불러오지 못했습니다.</p>}
      {!failed && !pageCount && <p role="status" className={styles.pdfStatus}>PDF 불러오는 중…</p>}
      <div className={styles.pdfViewport}>
        <div ref={containerRef} className={styles.pdfScroll}>
          <div className="pdfViewer" />
        </div>
      </div>
    </section>
  );
}
