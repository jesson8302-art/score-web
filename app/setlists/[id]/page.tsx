"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import type { Setlist } from "@/lib/types";

const TEMPO_COLOR: Record<string, string> = {
  SLOW: "bg-blue-100 text-blue-700",
  MEDIUM: "bg-green-100 text-green-700",
  FAST: "bg-red-100 text-red-700",
};

export default function SetlistViewPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [setlist, setSetlist] = useState<Setlist | null>(null);
  const [currentUid, setCurrentUid] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { router.replace("/login"); return; }
      setCurrentUid(user.uid);

      const snap = await getDoc(doc(db, "setlists", id));
      if (!snap.exists()) { router.replace("/setlists"); return; }
      const data = { id: snap.id, ...snap.data() } as Setlist;

      const canView =
        data.ownerUid === user.uid ||
        data.sharedWith.includes(user.uid) ||
        data.isPublic;
      if (!canView) { router.replace("/setlists"); return; }

      setSetlist(data);
      setLoading(false);
    });
  }, [router, id]);

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen text-gray-400">로딩 중...</div>;
  }
  if (!setlist) return null;

  const isOwner = setlist.ownerUid === currentUid;
  const sorted = [...setlist.items].sort((a, b) => a.order - b.order);

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <Link href="/setlists" className="text-sm text-blue-500 hover:underline">← 콘티 목록</Link>
            <h1 className="text-2xl font-bold mt-2">{setlist.title}</h1>
            <p className="text-sm text-gray-400 mt-1">{setlist.ownerNickname} · {sorted.length}곡</p>
          </div>
          {isOwner && (
            <Link
              href={`/setlists/${id}/edit`}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-sm hover:bg-blue-700 transition-colors"
            >
              편집
            </Link>
          )}
        </div>

        {sorted.length === 0 ? (
          <div className="text-center py-20 text-gray-400">곡이 없습니다.</div>
        ) : (
          <div className="flex flex-col gap-3">
            {sorted.map((item, idx) => (
              <Link
                key={item.scoreId}
                href={`/scores/${item.scoreId}`}
                className="bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow p-4 flex items-center gap-4"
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
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
