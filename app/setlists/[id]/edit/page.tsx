"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import {
  doc, getDoc, updateDoc, collection, getDocs,
  query, where, serverTimestamp, orderBy, arrayUnion, arrayRemove,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { auth, db } from "@/lib/firebase";
import type { Setlist, SetlistItem, Score } from "@/lib/types";

const TEMPO_COLOR: Record<string, string> = {
  SLOW: "bg-blue-100 text-blue-700",
  MEDIUM: "bg-green-100 text-green-700",
  FAST: "bg-red-100 text-red-700",
};

export default function SetlistEditPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [setlist, setSetlist] = useState<Setlist | null>(null);
  const [items, setItems] = useState<SetlistItem[]>([]);
  const [myScores, setMyScores] = useState<Score[]>([]);
  const [currentUid, setCurrentUid] = useState("");
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // QR / 공유 패널
  const [showQR, setShowQR] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [publicToken, setPublicToken] = useState("");
  const [copyDone, setCopyDone] = useState(false);

  // 팀원 관리
  const [nickSearch, setNickSearch] = useState("");
  const [searchResults, setSearchResults] = useState<{ uid: string; nickname: string }[]>([]);
  const [sharedUsers, setSharedUsers] = useState<{ uid: string; nickname: string }[]>([]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { router.replace("/login"); return; }
      setCurrentUid(user.uid);

      const [userSnap, slSnap, scoresSnap] = await Promise.all([
        getDoc(doc(db, "users", user.uid)),
        getDoc(doc(db, "setlists", id)),
        getDocs(query(collection(db, "scores"), where("uploaderUid", "==", user.uid), orderBy("createdAt", "desc"))),
      ]);

      if (!slSnap.exists()) { router.replace("/setlists"); return; }
      const data = { id: slSnap.id, ...slSnap.data() } as Setlist;
      if (data.ownerUid !== user.uid) { router.replace("/setlists"); return; }

      setNickname(userSnap.data()?.nickname ?? "");
      setSetlist(data);
      setItems([...data.items].sort((a, b) => a.order - b.order));
      setIsPublic(data.isPublic);
      setPublicToken(data.publicToken);
      setMyScores(scoresSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Score)));

      if (data.sharedWith?.length) {
        const members = await Promise.all(
          data.sharedWith.map(async (uid) => {
            const u = await getDoc(doc(db, "users", uid));
            return { uid, nickname: u.data()?.nickname ?? uid };
          })
        );
        setSharedUsers(members);
      }
      setLoading(false);
    });
  }, [router, id]);

  function scheduleSave(nextItems: SetlistItem[]) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaving(true);
    saveTimerRef.current = setTimeout(async () => {
      const ordered = nextItems.map((item, i) => ({ ...item, order: i }));
      await updateDoc(doc(db, "setlists", id), {
        items: ordered,
        updatedAt: serverTimestamp(),
      });
      setSaving(false);
    }, 1000);
  }

  function addScore(score: Score) {
    if (items.some((it) => it.scoreId === score.id)) return;
    const newItem: SetlistItem = {
      scoreId: score.id,
      title: score.title,
      key: score.key,
      bpm: score.bpm,
      tempoLabel: score.tempoLabel,
      order: items.length,
      memo: "",
    };
    const next = [...items, newItem];
    setItems(next);
    scheduleSave(next);
  }

  function removeItem(scoreId: string) {
    const next = items.filter((it) => it.scoreId !== scoreId);
    setItems(next);
    scheduleSave(next);
  }

  function updateMemo(scoreId: string, memo: string) {
    const next = items.map((it) => it.scoreId === scoreId ? { ...it, memo } : it);
    setItems(next);
    scheduleSave(next);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = items.findIndex((it) => it.scoreId === active.id);
    const newIdx = items.findIndex((it) => it.scoreId === over.id);
    const next = arrayMove(items, oldIdx, newIdx);
    setItems(next);
    scheduleSave(next);
  }

  async function togglePublic() {
    const next = !isPublic;
    setIsPublic(next);
    await updateDoc(doc(db, "setlists", id), { isPublic: next });
  }

  async function searchNickname() {
    if (!nickSearch.trim()) return;
    const q = query(collection(db, "users"), where("nickname", "==", nickSearch.trim()));
    const snap = await getDocs(q);
    setSearchResults(snap.docs.map((d) => ({ uid: d.id, nickname: d.data().nickname })));
  }

  async function invite(memberUid: string, memberNick: string) {
    await updateDoc(doc(db, "setlists", id), { sharedWith: arrayUnion(memberUid) });
    setSharedUsers((prev) => [...prev, { uid: memberUid, nickname: memberNick }]);
    setSearchResults([]);
    setNickSearch("");
  }

  async function removeMember(memberUid: string) {
    await updateDoc(doc(db, "setlists", id), { sharedWith: arrayRemove(memberUid) });
    setSharedUsers((prev) => prev.filter((u) => u.uid !== memberUid));
  }

  function copyLink() {
    const url = `${window.location.origin}/share/${publicToken}`;
    navigator.clipboard.writeText(url);
    setCopyDone(true);
    setTimeout(() => setCopyDone(false), 2000);
  }

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen text-gray-400">로딩 중...</div>;
  }

  const shareUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/share/${publicToken}`;

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <Link href="/setlists" className="text-sm text-blue-500 hover:underline">← 콘티 목록</Link>
            <h1 className="text-2xl font-bold mt-2">{setlist?.title}</h1>
          </div>
          <div className="flex items-center gap-2">
            {saving && <span className="text-xs text-gray-400">저장 중...</span>}
            <button
              onClick={() => setShowQR((v) => !v)}
              className="px-3 py-2 rounded-xl border border-gray-300 text-sm hover:bg-gray-50"
            >
              🔗 공유
            </button>
            <Link href={`/setlists/${id}`} className="px-4 py-2 bg-blue-600 text-white rounded-xl text-sm hover:bg-blue-700">
              보기
            </Link>
          </div>
        </div>

        {/* QR 공유 패널 */}
        {showQR && (
          <div className="bg-white rounded-2xl shadow-md p-5 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">공유 설정</h2>
              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-sm text-gray-600">공개 링크</span>
                <div
                  onClick={togglePublic}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${isPublic ? "bg-blue-600" : "bg-gray-300"}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${isPublic ? "translate-x-6" : "translate-x-1"}`} />
                </div>
              </label>
            </div>

            {isPublic && (
              <div className="flex flex-col items-center gap-4">
                <QRCodeDisplay url={shareUrl} />
                <div className="flex gap-2 w-full">
                  <input
                    readOnly
                    value={shareUrl}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 truncate"
                  />
                  <button
                    onClick={copyLink}
                    className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm hover:bg-gray-700 whitespace-nowrap"
                  >
                    {copyDone ? "복사됨 ✓" : "복사"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 팀원 관리 */}
        <div className="bg-white rounded-2xl shadow-md p-5 mb-6">
          <h2 className="font-semibold mb-3">팀원 관리</h2>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={nickSearch}
              onChange={(e) => setNickSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchNickname()}
              placeholder="닉네임으로 검색"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button onClick={searchNickname} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm">
              검색
            </button>
          </div>
          {searchResults.length > 0 && (
            <div className="border border-gray-200 rounded-lg mb-3 overflow-hidden">
              {searchResults.map((u) => (
                <div key={u.uid} className="flex items-center justify-between px-3 py-2 hover:bg-gray-50">
                  <span className="text-sm">{u.nickname}</span>
                  <button onClick={() => invite(u.uid, u.nickname)} className="text-xs text-blue-600 hover:underline">
                    초대
                  </button>
                </div>
              ))}
            </div>
          )}
          {sharedUsers.length > 0 ? (
            <div className="flex flex-col gap-1">
              {sharedUsers.map((u) => (
                <div key={u.uid} className="flex items-center justify-between py-1">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-bold">
                      {u.nickname[0]}
                    </div>
                    <span className="text-sm">{u.nickname}</span>
                  </div>
                  <button onClick={() => removeMember(u.uid)} className="text-xs text-red-500 hover:underline">
                    제거
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400">공유된 팀원이 없습니다.</p>
          )}
        </div>

        {/* 콘티 편집 */}
        <div className="bg-white rounded-2xl shadow-md p-5 mb-6">
          <h2 className="font-semibold mb-4">곡 목록</h2>
          {items.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">아래에서 악보를 추가하세요.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={items.map((it) => it.scoreId)} strategy={verticalListSortingStrategy}>
                {items.map((item, idx) => (
                  <SortableItem
                    key={item.scoreId}
                    item={item}
                    index={idx}
                    onDelete={() => removeItem(item.scoreId)}
                    onMemoChange={(memo) => updateMemo(item.scoreId, memo)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* 악보 추가 */}
        <div className="bg-white rounded-2xl shadow-md p-5">
          <h2 className="font-semibold mb-4">악보 추가</h2>
          {myScores.length === 0 ? (
            <p className="text-sm text-gray-400">업로드한 악보가 없습니다.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {myScores.map((score) => {
                const already = items.some((it) => it.scoreId === score.id);
                return (
                  <div
                    key={score.id}
                    className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                      already ? "border-gray-100 bg-gray-50 opacity-50" : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium">{score.title}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{score.key}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${TEMPO_COLOR[score.tempoLabel]}`}>
                          {score.tempoLabel}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => addScore(score)}
                      disabled={already}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-40 hover:bg-blue-700 disabled:cursor-not-allowed"
                    >
                      {already ? "추가됨" : "추가"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function SortableItem({
  item, index, onDelete, onMemoChange,
}: {
  item: SetlistItem;
  index: number;
  onDelete: () => void;
  onMemoChange: (memo: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.scoreId,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const TEMPO_COLOR: Record<string, string> = {
    SLOW: "bg-blue-100 text-blue-700",
    MEDIUM: "bg-green-100 text-green-700",
    FAST: "bg-red-100 text-red-700",
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-start gap-3 p-3 rounded-xl border mb-2 bg-white transition-shadow ${
        isDragging ? "shadow-lg border-blue-300" : "border-gray-200"
      }`}
    >
      <button
        {...attributes}
        {...listeners}
        className="mt-1 text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing touch-none"
      >
        ⠿
      </button>
      <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
        {index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm truncate">{item.title}</span>
          <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{item.key}</span>
          <span className={`text-xs px-1.5 py-0.5 rounded ${TEMPO_COLOR[item.tempoLabel]}`}>
            {item.tempoLabel}
          </span>
        </div>
        <input
          type="text"
          value={item.memo}
          onChange={(e) => onMemoChange(e.target.value)}
          placeholder="메모 (전조, 주의사항 등)"
          className="mt-1.5 w-full px-2 py-1 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400"
        />
      </div>
      <button
        onClick={onDelete}
        className="text-red-400 hover:text-red-600 transition-colors mt-0.5 text-lg leading-none"
      >
        ×
      </button>
    </div>
  );
}

function QRCodeDisplay({ url }: { url: string }) {
  const [QRCodeCanvas, setQRCodeCanvas] = useState<any>(null);

  useEffect(() => {
    import("qrcode.react").then((mod) => setQRCodeCanvas(() => mod.QRCodeCanvas));
  }, []);

  function downloadQR() {
    const canvas = document.getElementById("qr-canvas") as HTMLCanvasElement;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "setlist-qr.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  if (!QRCodeCanvas) return <div className="w-40 h-40 bg-gray-100 rounded-xl animate-pulse" />;

  return (
    <div className="flex flex-col items-center gap-3">
      <QRCodeCanvas id="qr-canvas" value={url} size={160} level="M" />
      <button
        onClick={downloadQR}
        className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200 transition-colors"
      >
        QR PNG 다운로드
      </button>
    </div>
  );
}
