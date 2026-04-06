"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

export type AnnotationTool = "select" | "pen" | "highlighter" | "text" | "eraser";

const COLORS = ["#000000", "#e53e3e", "#dd6b20", "#ecc94b", "#38a169", "#3182ce", "#805ad5", "#ffffff"];
const WIDTHS = [2, 5, 10];
const TOOL_LABEL: Record<AnnotationTool, string> = {
  select: "↖", pen: "✏️", highlighter: "🖊", text: "T", eraser: "⌫",
};

interface Props {
  scoreId: string;
  uid: string;
  pageNum?: number;  // undefined = image, 숫자 = PDF 페이지
  width: number;
  height: number;
  readOnly?: boolean;
}

export default function AnnotationCanvas({ scoreId, uid, pageNum, width, height, readOnly }: Props) {
  const canvasElRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<any>(null);
  const fabricModRef = useRef<any>(null);
  const historyRef = useRef<string[]>([]);
  const redoRef = useRef<string[]>([]);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoadingRef = useRef(false);

  const [tool, setTool] = useState<AnnotationTool>("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [penWidth, setPenWidth] = useState(WIDTHS[0]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const getDocRef = useCallback(() => {
    if (pageNum !== undefined) {
      return doc(db, `scores/${scoreId}/annotations/${uid}/pages/${pageNum}`);
    }
    return doc(db, `scores/${scoreId}/annotations/${uid}`);
  }, [scoreId, uid, pageNum]);

  const scheduleSave = useCallback(
    (canvas: any) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          const fabricJSON = JSON.stringify(canvas.toJSON());
          await setDoc(getDocRef(), { fabricJSON, updatedAt: serverTimestamp() }, { merge: true });
        } catch (e) {
          console.error("[annotation] save failed", e);
        }
      }, 2000);
    },
    [getDocRef]
  );

  function applyTool(canvas: any, t: AnnotationTool, c: string, w: number) {
    const fabric = fabricModRef.current;
    if (!canvas || !fabric) return;

    canvas.off("mouse:down");
    canvas.off("mouse:move");
    canvas.off("mouse:up");
    canvas.isDrawingMode = false;
    canvas.selection = false;
    canvas.defaultCursor = "crosshair";

    if (t === "select") {
      canvas.selection = true;
      canvas.defaultCursor = "default";
    } else if (t === "pen") {
      canvas.isDrawingMode = true;
      canvas.freeDrawingBrush = new fabric.fabric.PencilBrush(canvas);
      canvas.freeDrawingBrush.color = c;
      canvas.freeDrawingBrush.width = w;
    } else if (t === "highlighter") {
      canvas.isDrawingMode = true;
      canvas.freeDrawingBrush = new fabric.fabric.PencilBrush(canvas);
      const hex = c.replace("#", "");
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      canvas.freeDrawingBrush.color = `rgba(${r},${g},${b},0.35)`;
      canvas.freeDrawingBrush.width = w * 5;
    } else if (t === "text") {
      canvas.defaultCursor = "text";
      canvas.on("mouse:down", (opt: any) => {
        if (opt.target) return; // 기존 오브젝트 클릭 시 무시
        const ptr = canvas.getPointer(opt.e);
        const text = new fabric.fabric.IText("텍스트", {
          left: ptr.x,
          top: ptr.y,
          fontSize: 18,
          fill: c,
          fontFamily: "sans-serif",
          editable: true,
        });
        canvas.add(text);
        canvas.setActiveObject(text);
        text.enterEditing();
        text.selectAll();
        canvas.renderAll();
      });
    } else if (t === "eraser") {
      canvas.defaultCursor = "crosshair";
      let erasing = false;
      canvas.on("mouse:down", () => { erasing = true; });
      canvas.on("mouse:up", () => { erasing = false; });
      canvas.on("mouse:move", (opt: any) => {
        if (!erasing) return;
        const ptr = canvas.getPointer(opt.e);
        const toRemove = canvas.getObjects().filter((obj: any) =>
          obj.containsPoint && obj.containsPoint(new fabric.fabric.Point(ptr.x, ptr.y))
        );
        toRemove.forEach((obj: any) => canvas.remove(obj));
        if (toRemove.length > 0) canvas.renderAll();
      });
    }
  }

  // 초기화
  useEffect(() => {
    if (!canvasElRef.current || width === 0 || height === 0) return;
    let mounted = true;
    let canvas: any;

    (async () => {
      const fabricMod = await import("fabric");
      if (!mounted) return;
      fabricModRef.current = fabricMod;

      canvas = new fabricMod.fabric.Canvas(canvasElRef.current!, {
        width,
        height,
        isDrawingMode: !readOnly,
        selection: false,
        renderOnAddRemove: true,
      });
      fabricRef.current = canvas;

      // 저장된 어노테이션 로드
      isLoadingRef.current = true;
      try {
        const snap = await getDoc(getDocRef());
        if (snap.exists() && snap.data()?.fabricJSON) {
          await canvas.loadFromJSON(JSON.parse(snap.data().fabricJSON));
          canvas.renderAll();
        }
      } catch (e) {
        console.error("[annotation] load failed", e);
      } finally {
        isLoadingRef.current = false;
      }

      historyRef.current = [JSON.stringify(canvas.toJSON())];
      if (!readOnly) applyTool(canvas, tool, color, penWidth);

      const onChange = () => {
        if (isLoadingRef.current) return;
        historyRef.current.push(JSON.stringify(canvas.toJSON()));
        if (historyRef.current.length > 50) historyRef.current.shift();
        redoRef.current = [];
        setCanUndo(historyRef.current.length > 1);
        setCanRedo(false);
        scheduleSave(canvas);
      };
      canvas.on("object:added", onChange);
      canvas.on("object:modified", onChange);
      canvas.on("object:removed", onChange);
    })();

    return () => {
      mounted = false;
      canvas?.dispose();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreId, uid, pageNum]);

  // 캔버스 크기 업데이트
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas || width === 0 || height === 0) return;
    canvas.setWidth(width);
    canvas.setHeight(height);
    canvas.renderAll();
  }, [width, height]);

  // readOnly 전환 시 캔버스 모드 동기화 (뷰어↔편집 전환)
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    if (readOnly) {
      canvas.isDrawingMode = false;
      canvas.selection = false;
      canvas.defaultCursor = "default";
      canvas.off("mouse:down");
      canvas.off("mouse:move");
      canvas.off("mouse:up");
    } else {
      applyTool(canvas, tool, color, penWidth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  // 도구 변경
  useEffect(() => {
    if (readOnly) return;
    applyTool(fabricRef.current, tool, color, penWidth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, color, penWidth]);

  // 키보드 단축키
  useEffect(() => {
    if (readOnly) return;
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); handleUndo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === "y") { e.preventDefault(); handleRedo(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  function handleUndo() {
    const canvas = fabricRef.current;
    if (!canvas || historyRef.current.length <= 1) return;
    const current = historyRef.current.pop()!;
    redoRef.current.push(current);
    const prev = historyRef.current[historyRef.current.length - 1];
    isLoadingRef.current = true;
    canvas.loadFromJSON(JSON.parse(prev), () => {
      canvas.renderAll();
      isLoadingRef.current = false;
      setCanUndo(historyRef.current.length > 1);
      setCanRedo(true);
      scheduleSave(canvas);
    });
  }

  function handleRedo() {
    const canvas = fabricRef.current;
    if (!canvas || redoRef.current.length === 0) return;
    const next = redoRef.current.pop()!;
    historyRef.current.push(next);
    isLoadingRef.current = true;
    canvas.loadFromJSON(JSON.parse(next), () => {
      canvas.renderAll();
      isLoadingRef.current = false;
      setCanUndo(true);
      setCanRedo(redoRef.current.length > 0);
      scheduleSave(canvas);
    });
  }

  // canvas를 항상 첫 번째 자식(position 0)으로 고정하여 readOnly 전환 시
  // React가 canvas를 재마운트하지 않도록 함 → Fabric.js 인스턴스 유지
  return (
    <div className={`absolute inset-0 z-10 ${readOnly ? "pointer-events-none" : ""}`}>
      <canvas ref={canvasElRef} />

      {/* 툴바: readOnly=false 일 때만 렌더링 (canvas 뒤 → absolute로 시각적 위치 독립) */}
      {!readOnly && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-gray-200 rounded-2xl px-3 py-2 shadow-lg flex-wrap justify-center max-w-[95vw]">
          {/* 도구 */}
          {(["select", "pen", "highlighter", "text", "eraser"] as AnnotationTool[]).map((t) => (
            <button
              key={t}
              onClick={() => setTool(t)}
              title={t}
              className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm transition-colors ${
                tool === t ? "bg-blue-600 text-white" : "hover:bg-gray-100 text-gray-700"
              }`}
            >
              {TOOL_LABEL[t]}
            </button>
          ))}

          <div className="w-px h-5 bg-gray-200" />

          {/* 색상 */}
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={`w-5 h-5 rounded-full border-2 flex-shrink-0 transition-transform ${
                color === c ? "scale-125 border-blue-500" : "border-gray-300"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}

          <div className="w-px h-5 bg-gray-200" />

          {/* 굵기 */}
          {WIDTHS.map((w) => (
            <button
              key={w}
              onClick={() => setPenWidth(w)}
              className={`px-2 h-8 flex items-center justify-center rounded-lg transition-colors ${
                penWidth === w ? "bg-blue-600" : "hover:bg-gray-100"
              }`}
            >
              <div
                className="rounded-full"
                style={{
                  width: w + 8,
                  height: w,
                  backgroundColor: penWidth === w ? "white" : "#374151",
                }}
              />
            </button>
          ))}

          <div className="w-px h-5 bg-gray-200" />

          {/* 실행취소/다시실행 */}
          <button
            onClick={handleUndo}
            disabled={!canUndo}
            title="실행취소 (Ctrl+Z)"
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors"
          >
            ↩
          </button>
          <button
            onClick={handleRedo}
            disabled={!canRedo}
            title="다시실행 (Ctrl+Y)"
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors"
          >
            ↪
          </button>
        </div>
      )}
    </div>
  );
}
