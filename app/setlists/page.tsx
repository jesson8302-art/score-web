"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  collection, getDocs, addDoc, query, where,
  serverTimestamp, orderBy,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { v4 as uuidv4 } from "uuid";
import { auth, db } from "@/lib/firebase";
import type { Setlist } from "@/lib/types";

export default function SetlistsPage() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [nickname, setNickname] = useState("");
  const [mine, setMine] = useState<Setlist[]>([]);
  const [shared, setShared] = useState<Setlist[]>([]);
  const [tab, setTab] = useState<"mine" | "shared">("mine");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { router.replace("/login"); return; }
      const { doc, getDoc } = await import("firebase/firestore");
      const userSnap = await getDoc(doc(db, "users", user.uid));
      setUid(user.uid);
      setNickname(userSnap.data()?.nickname ?? "");

      const [mineSnap, sharedSnap] = await Promise.all([
        getDocs(query(collection(db, "setlists"), where("ownerUid", "==", user.uid), orderBy("createdAt", "desc"))),
        getDocs(query(collection(db, "setlists"), where("sharedWith", "array-contains", user.uid), orderBy("createdAt", "desc"))),
      ]);

      setMine(mineSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Setlist)));
      setShared(sharedSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Setlist)));
      setLoading(false);
    });
  }, [router]);

  async function createSetlist() {
    if (!newTitle.trim() || !uid) return;
    setCreating(true);
    try {
      const ref = await addDoc(collection(db, "setlists"), {
        title: newTitle.trim(),
        ownerUid: uid,
        ownerNickname: nickname,
        items: [],
        sharedWith: [],
        publicToken: uuidv4(),
        isPublic: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      router.push(`/setlists/${ref.id}/edit`);
    } finally {
      setCreating(false);
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen text-gray-400">로딩 중...</div>;
  }

  const list = tab === "mine" ? mine : shared;

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">콘티 (세트리스트)</h1>
          <button
            onClick={() => setShowNew((v) => !v)}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors text-sm font-medium"
          >
            + 새 콘티
          </button>
        </div>

        {showNew && (
          <div className="bg-white rounded-2xl shadow-md p-5 mb-6 flex gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && createSetlist()}
              placeholder="콘티 제목"
              autoFocus
              className="flex-1 px-4 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={createSetlist}
              disabled={creating || !newTitle.trim()}
              className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {creating ? "생성 중..." : "생성"}
            </button>
          </div>
        )}

        {/* 탭 */}
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6">
          {(["mine", "shared"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t ? "bg-white shadow text-gray-900" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {t === "mine" ? `내 콘티 (${mine.length})` : `공유받은 콘티 (${shared.length})`}
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            {tab === "mine" ? "아직 만든 콘티가 없습니다." : "공유받은 콘티가 없습니다."}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {list.map((sl) => (
              <SetlistCard key={sl.id} setlist={sl} isOwner={sl.ownerUid === uid} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function SetlistCard({ setlist, isOwner }: { setlist: Setlist; isOwner: boolean }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow p-4 flex items-center justify-between">
      <div>
        <div className="flex items-center gap-2">
          <p className="font-semibold">{setlist.title}</p>
          {setlist.isPublic && (
            <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">공개</span>
          )}
        </div>
        <p className="text-sm text-gray-400 mt-0.5">
          {setlist.ownerNickname} · {setlist.items.length}곡
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={`/setlists/${setlist.id}`}
          className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
        >
          보기
        </Link>
        {isOwner && (
          <Link
            href={`/setlists/${setlist.id}/edit`}
            className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            편집
          </Link>
        )}
      </div>
    </div>
  );
}
