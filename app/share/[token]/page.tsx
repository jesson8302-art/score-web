"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { collection, getDocs, query, where, doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Setlist, SetlistItem, Score } from "@/lib/types";

const TEMPO_COLOR: Record<string, string> = {
  SLOW: "bg-blue-100 text-blue-700",
  MEDIUM: "bg-green-100 text-green-700",
  FAST: "bg-red-100 text-red-700",
};

export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const [setlist, setSetlist] = useState<Setlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [activeScore, setActiveScore] = useState<Score | null>(null);
  const [scoreLoading, setScoreLoading] = useState(false);

  useEffect(() => {
    async function load() {
      const q = query(
        collection(db, "setlists"),
        where("publicToken", "==", token),
        where("isPublic", "==", true)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setSetlist({ id: snap.docs[0].id, ...snap.docs[0].data() } as Setlist);
      setLoading(false);
    }
    load();
  }, [token]);

  async function viewScore(item: SetlistItem) {
    if (activeScore?.id === item.scoreId) { setActiveScore(null); return; }
    setScoreLoading(true);
    const snap = await getDoc(doc(db, "scores", item.scoreId));
    setActiveScore(snap.exists() ? { id: snap.id, ...snap.data() } as Score : null);
    setScoreLoading(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-400">로딩 중...</div>
    );
  }

  if (notFound || !setlist) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 text-gray-400">
        <p className="text-xl">공유된 콘티를 찾을 수 없습니다.</p>
        <p className="text-sm">링크가 만료되었거나 공개 설정이 꺼져있을 수 있습니다.</p>
        <Link href="/" className="text-blue-500 hover:underline">홈으로</Link>
      </div>
    );
  }

  const sorted = [...setlist.items].sort((a, b) => a.order - b.order);

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        {/* 헤더 */}
        <div className="mb-8 text-center">
          <p className="text-sm text-gray-400 mb-1">공유된 콘티</p>
          <h1 className="text-3xl font-bold">{setlist.title}</h1>
          <p className="text-gray-500 mt-2">{setlist.ownerNickname} · {sorted.length}곡</p>
        </div>

        {/* 곡 목록 */}
        <div className="flex flex-col gap-3 mb-10">
          {sorted.map((item, idx) => (
            <div key={item.scoreId}>
              <button
                onClick={() => viewScore(item)}
                className={`w-full text-left bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow p-4 flex items-center gap-4 ${
                  activeScore?.id === item.scoreId ? "ring-2 ring-blue-500" : ""
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center flex-shrink-0">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{item.title}</p>
                  {item.memo && <p className="text-xs text-gray-400 mt-0.5 truncate">{item.memo}</p>}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{item.key}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${TEMPO_COLOR[item.tempoLabel]}`}>
                    {item.tempoLabel}
                  </span>
                  <span className="text-gray-300 text-sm">{activeScore?.id === item.scoreId ? "▲" : "▼"}</span>
                </div>
              </button>

              {/* 인라인 악보 뷰어 */}
              {activeScore?.id === item.scoreId && (
                <div className="mt-2 bg-white rounded-2xl shadow-md p-4">
                  {scoreLoading ? (
                    <div className="flex items-center justify-center h-40 text-gray-400">로딩 중...</div>
                  ) : activeScore.fileType === "image" ? (
                    <Image
                      src={activeScore.fileURL}
                      alt={activeScore.title}
                      width={0}
                      height={0}
                      sizes="100vw"
                      className="w-full h-auto rounded-xl"
                      unoptimized
                    />
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <p className="mb-3">PDF 악보입니다.</p>
                      <a
                        href={activeScore.fileURL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-500 hover:underline text-sm"
                      >
                        PDF 열기 →
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 text-center">
          <p className="font-semibold text-gray-800 mb-1">악보를 직접 관리하고 싶으신가요?</p>
          <p className="text-sm text-gray-500 mb-4">
            Score Web에서 악보 업로드, 어노테이션, 콘티 공유까지 무료로 사용해보세요.
          </p>
          <Link
            href="/login"
            className="inline-block px-6 py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors"
          >
            무료로 시작하기 →
          </Link>
        </div>
      </div>
    </main>
  );
}
