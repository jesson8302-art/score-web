"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import type { Score, TempoLabel } from "@/lib/types";

const TEMPO_COLOR: Record<string, string> = {
  SLOW: "bg-blue-100 text-blue-700",
  MEDIUM: "bg-green-100 text-green-700",
  FAST: "bg-red-100 text-red-700",
};

const MAJOR_KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MINOR_KEYS = ["Cm", "C#m", "Dm", "D#m", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "A#m", "Bm"];
const ALL_KEYS = ["", ...MAJOR_KEYS, ...MINOR_KEYS];
const TEMPOS: TempoLabel[] = ["SLOW", "MEDIUM", "FAST"];

export default function ScoresPage() {
  const router = useRouter();
  const [scores, setScores] = useState<Score[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUid, setCurrentUid] = useState("");

  // 필터 상태
  const [search, setSearch] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [filterTempos, setFilterTempos] = useState<Set<TempoLabel>>(new Set());

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { router.replace("/login"); return; }
      setCurrentUid(user.uid);

      const snap = await getDocs(query(collection(db, "scores"), orderBy("createdAt", "desc")));
      setScores(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Score)));
      setLoading(false);
    });
  }, [router]);

  function toggleTempo(t: TempoLabel) {
    setFilterTempos((prev) => {
      const next = new Set(prev);
      next.has(t) ? next.delete(t) : next.add(t);
      return next;
    });
  }

  function resetFilters() {
    setSearch("");
    setFilterKey("");
    setFilterTempos(new Set());
  }

  const hasFilter = search || filterKey || filterTempos.size > 0;

  const filtered = scores.filter((s) => {
    if (search && !s.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterKey && s.key !== filterKey) return false;
    if (filterTempos.size > 0 && !filterTempos.has(s.tempoLabel)) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-400">로딩 중...</div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      {/* 상단 고정 바 */}
      <div className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm px-4 py-3">
        <div className="max-w-5xl mx-auto flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="제목 검색..."
              className="flex-1 px-4 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <select
              value={filterKey}
              onChange={(e) => setFilterKey(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">전체 키</option>
              <optgroup label="장조">
                {MAJOR_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </optgroup>
              <optgroup label="단조">
                {MINOR_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </optgroup>
            </select>
            <Link
              href="/upload"
              className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium text-sm whitespace-nowrap"
            >
              + 업로드
            </Link>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {TEMPOS.map((t) => (
              <button
                key={t}
                onClick={() => toggleTempo(t)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  filterTempos.has(t) ? TEMPO_COLOR[t] + " ring-2 ring-offset-1 ring-current" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {t}
              </button>
            ))}
            {hasFilter && (
              <button
                onClick={resetFilters}
                className="px-3 py-1 rounded-full text-xs text-red-500 bg-red-50 hover:bg-red-100 transition-colors ml-1"
              >
                필터 초기화 ✕
              </button>
            )}
            <span className="text-xs text-gray-400 ml-auto">{filtered.length}개</span>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">악보 목록</h1>
          <Link href="/setlists" className="text-sm text-blue-500 hover:underline">
            콘티(세트리스트) →
          </Link>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-gray-400">
            {hasFilter ? (
              <>
                <p className="text-lg">검색 결과가 없습니다.</p>
                <button onClick={resetFilters} className="mt-3 text-blue-500 underline text-sm">
                  필터 초기화
                </button>
              </>
            ) : (
              <>
                <p className="text-lg">아직 업로드된 악보가 없습니다.</p>
                <Link href="/upload" className="mt-4 text-blue-500 underline text-sm">
                  첫 번째 악보를 업로드해보세요
                </Link>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {filtered.map((score) => (
              <ScoreCard key={score.id} score={score} currentUid={currentUid} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function ScoreCard({ score, currentUid }: { score: Score; currentUid: string }) {
  const isShared = score.uploaderUid !== currentUid && (score.sharedWith ?? []).includes(currentUid);

  return (
    <Link
      href={`/scores/${score.id}`}
      className="group block bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow overflow-hidden"
    >
      <div className="aspect-[3/4] bg-gray-100 relative overflow-hidden">
        {score.fileType === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={score.fileURL}
            alt={score.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
            <PdfIcon />
            {score.pageCount && <span className="text-xs">{score.pageCount}페이지</span>}
          </div>
        )}
        {isShared && (
          <span className="absolute top-2 right-2 bg-purple-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
            공유됨
          </span>
        )}
      </div>
      <div className="p-3">
        <p className="font-semibold text-sm truncate">{score.title}</p>
        <p className="text-xs text-gray-400 mt-0.5 truncate">{score.uploaderNickname}</p>
        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{score.key}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${TEMPO_COLOR[score.tempoLabel]}`}>
            {score.tempoLabel}
          </span>
        </div>
      </div>
    </Link>
  );
}

function PdfIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="13" x2="15" y2="13" />
      <line x1="9" y1="17" x2="15" y2="17" />
    </svg>
  );
}
