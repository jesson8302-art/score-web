"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  url: string;
  pageCount?: number;
  onPageChange?: (page: number) => void;
  onCanvasSize?: (width: number, height: number) => void;
}

export default function PdfViewer({ url, pageCount, onPageChange, onCanvasSize }: Props) {
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(pageCount ?? 0);
  const [scale, setScale] = useState(1.5);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfRef = useRef<any>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPdf() {
      const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
      GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";

      const pdf = await getDocument(url).promise;
      if (cancelled) return;
      pdfRef.current = pdf;
      setTotalPages(pdf.numPages);
      renderPage(1, pdf, scale);
    }

    loadPdf();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    if (pdfRef.current) renderPage(currentPage, pdfRef.current, scale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, scale]);

  async function renderPage(pageNum: number, pdf: any, s: number) {
    if (!canvasRef.current) return;

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: s });
    const canvas = canvasRef.current;
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    onCanvasSize?.(viewport.width, viewport.height);

    const task = page.render({
      canvasContext: canvas.getContext("2d")!,
      viewport,
    });
    renderTaskRef.current = task;
    try {
      await task.promise;
    } catch {
      // 취소된 렌더 무시
    }
  }

  function changePage(next: number) {
    setCurrentPage(next);
    onPageChange?.(next);
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {/* 컨트롤 바 */}
      <div className="flex items-center gap-3 bg-white border border-gray-200 rounded-xl px-4 py-2 shadow-sm">
        <button
          onClick={() => changePage(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="px-3 py-1 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors text-sm"
        >
          ← 이전
        </button>
        <span className="text-sm text-gray-600 min-w-[80px] text-center">
          {currentPage} / {totalPages}
        </span>
        <button
          onClick={() => changePage(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="px-3 py-1 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors text-sm"
        >
          다음 →
        </button>
        <div className="w-px h-5 bg-gray-200" />
        <button
          onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}
          className="px-3 py-1 rounded-lg hover:bg-gray-100 transition-colors text-sm"
        >
          −
        </button>
        <span className="text-sm text-gray-600 w-12 text-center">{Math.round(scale * 100)}%</span>
        <button
          onClick={() => setScale((s) => Math.min(3, +(s + 0.25).toFixed(2)))}
          className="px-3 py-1 rounded-lg hover:bg-gray-100 transition-colors text-sm"
        >
          +
        </button>
      </div>

      {/* 캔버스 */}
      <div className="overflow-auto max-w-full rounded-xl shadow border border-gray-100">
        <canvas ref={canvasRef} className="block" />
      </div>
    </div>
  );
}
