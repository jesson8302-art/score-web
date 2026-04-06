"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { doc, getDoc, updateDoc, arrayUnion, arrayRemove, collection, query, where, getDocs } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import type { Score } from "@/lib/types";
import dynamic from "next/dynamic";

const PdfViewer = dynamic(() => import("@/components/PdfViewer"), { ssr: false });
const AnnotationCanvas = dynamic(() => import("@/components/AnnotationCanvas"), { ssr: false });

const TEMPO_COLOR: Record<string, string> = {
  SLOW: "bg-blue-100 text-blue-700",
  MEDIUM: "bg-green-100 text-green-700",
  FAST: "bg-red-100 text-red-700",
};

export default function ScoreViewerPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [score, setScore] = useState<Score | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUid, setCurrentUid] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [pdfPage, setPdfPage] = useState(1);
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });
  const imageRef = useRef<HTMLDivElement>(null);

  // 팀 공유 패널 상태
  const [showShare, setShowShare] = useState(false);
  const [nickSearch, setNickSearch] = useState("");
  const [searchResults, setSearchResults] = useState<{ uid: string; nickname: string }[]>([]);
  const [sharedUsers, setSharedUsers] = useState<{ uid: string; nickname: string }[]>([]);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { router.replace("/login"); return; }
      setCurrentUid(user.uid);

      const snap = await getDoc(doc(db, "scores", id));
      if (!snap.exists()) { router.replace("/scores"); return; }
      const data = { id: snap.id, ...snap.data() } as Score;
      setScore(data);
      setLoading(false);

      // 공유된 멤버 닉네임 로드
      if (data.sharedWith?.length) {
        const members = await Promise.all(
          data.sharedWith.map(async (uid) => {
            const u = await getDoc(doc(db, "users", uid));
            return { uid, nickname: u.data()?.nickname ?? uid };
          })
        );
        setSharedUsers(members);
      }
    });
  }, [router, id]);

  // 이미지 컨테이너 크기 관찰
  useEffect(() => {
    if (!imageRef.current || score?.fileType !== "image") return;
    const obs = new ResizeObserver(([entry]) => {
      setCanvasSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    obs.observe(imageRef.current);
    return () => obs.disconnect();
  }, [score?.fileType, loading]);

  async function searchNickname() {
    if (!nickSearch.trim()) return;
    const q = query(collection(db, "users"), where("nickname", "==", nickSearch.trim()));
    const snap = await getDocs(q);
    setSearchResults(snap.docs.map((d) => ({ uid: d.id, nickname: d.data().nickname })));
  }

  async function invite(uid: string, nickname: string) {
    if (!score) return;
    await updateDoc(doc(db, "scores", id), { sharedWith: arrayUnion(uid) });
    setSharedUsers((prev) => [...prev, { uid, nickname }]);
    setSearchResults([]);
    setNickSearch("");
  }

  async function removeShared(uid: string) {
    await updateDoc(doc(db, "scores", id), { sharedWith: arrayRemove(uid) });
    setSharedUsers((prev) => prev.filter((u) => u.uid !== uid));
  }

  const isOwner = score?.uploaderUid === currentUid;
  const canAnnotate = isOwner || (score?.sharedWith ?? []).includes(currentUid);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-400">로딩 중...</div>
    );
  }
  if (!score) return null;

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        {/* 헤더 */}
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <Link href="/scores" className="text-sm text-blue-500 hover:underline">← 목록으로</Link>
            <h1 className="text-2xl font-bold mt-2">{score.title}</h1>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="text-sm text-gray-500">{score.uploaderNickname}</span>
              <span className="text-gray-300">·</span>
              <span className="text-sm bg-gray-100 text-gray-600 px-2.5 py-0.5 rounded-full">{score.key}</span>
              <span className={`text-sm px-2.5 py-0.5 rounded-full ${TEMPO_COLOR[score.tempoLabel]}`}>
                {score.tempoLabel} · {score.bpm} BPM
              </span>
              {score.fileType === "pdf" && score.pageCount && (
                <span className="text-sm bg-gray-100 text-gray-600 px-2.5 py-0.5 rounded-full">
                  {score.pageCount}페이지
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {canAnnotate && (
              <button
                onClick={() => setIsEditing((v) => !v)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  isEditing ? "bg-gray-200 text-gray-700" : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                {isEditing ? "뷰어 모드" : "편집 모드"}
              </button>
            )}
            {isOwner && (
              <button
                onClick={() => setShowShare((v) => !v)}
                className="px-4 py-2 rounded-xl text-sm font-medium border border-gray-300 hover:bg-gray-50 transition-colors"
              >
                👥 공유
              </button>
            )}
          </div>
        </div>

        {/* 팀 공유 패널 */}
        {showShare && (
          <div className="mb-6 bg-white rounded-2xl shadow-md p-5">
            <h2 className="font-semibold mb-3">팀원 관리</h2>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={nickSearch}
                onChange={(e) => setNickSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && searchNickname()}
                placeholder="닉네임 검색"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={searchNickname}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
              >
                검색
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="border border-gray-200 rounded-lg mb-3 overflow-hidden">
                {searchResults.map((u) => (
                  <div key={u.uid} className="flex items-center justify-between px-3 py-2 hover:bg-gray-50">
                    <span className="text-sm">{u.nickname}</span>
                    <button
                      onClick={() => invite(u.uid, u.nickname)}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      초대
                    </button>
                  </div>
                ))}
              </div>
            )}

            {sharedUsers.length > 0 ? (
              <div>
                <p className="text-xs text-gray-500 mb-2">공유된 팀원</p>
                {sharedUsers.map((u) => (
                  <div key={u.uid} className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-medium">
                        {u.nickname[0]}
                      </div>
                      <span className="text-sm">{u.nickname}</span>
                    </div>
                    <button
                      onClick={() => removeShared(u.uid)}
                      className="text-xs text-red-500 hover:underline"
                    >
                      제거
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-400">공유된 팀원이 없습니다.</p>
            )}
          </div>
        )}

        {/* 뷰어 */}
        <div className="bg-white rounded-2xl shadow-md p-4">
          {score.fileType === "image" ? (
            <div className="relative" ref={imageRef}>
              <Image
                src={score.fileURL}
                alt={score.title}
                width={0}
                height={0}
                sizes="100vw"
                className="w-full h-auto rounded-xl"
                unoptimized
              />
              {canvasSize.w > 0 && (
                <AnnotationCanvas
                  scoreId={id}
                  uid={currentUid}
                  width={canvasSize.w}
                  height={canvasSize.h}
                  readOnly={!isEditing}
                />
              )}
            </div>
          ) : (
            <div className="relative">
              <PdfViewer
                url={score.fileURL}
                pageCount={score.pageCount}
                onPageChange={setPdfPage}
                onCanvasSize={(w, h) => setCanvasSize({ w, h })}
              />
              {canvasSize.w > 0 && (
                <div className="absolute" style={{ top: 52, left: "50%", transform: "translateX(-50%)" }}>
                  <div className="relative" style={{ width: canvasSize.w, height: canvasSize.h }}>
                    <AnnotationCanvas
                      scoreId={id}
                      uid={currentUid}
                      pageNum={pdfPage}
                      width={canvasSize.w}
                      height={canvasSize.h}
                      readOnly={!isEditing}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
