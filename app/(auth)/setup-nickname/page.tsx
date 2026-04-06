"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  doc,
  getDoc,
  writeBatch,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

export default function SetupNicknamePage() {
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // 인증 확인 + 이미 닉네임 있으면 홈으로
  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }
      const snap = await getDoc(doc(db, "users", user.uid));
      if (snap.exists() && snap.data()?.nickname) {
        router.replace("/");
        return;
      }
      setUid(user.uid);
    });
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!uid) return;

    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 12) {
      setError("닉네임은 2~12자로 입력해주세요.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const batch = writeBatch(db);

      // users/{uid} 닉네임 업데이트 (문서 없으면 생성, 있으면 병합)
      batch.set(
        doc(db, "users", uid),
        { nickname: trimmed, updatedAt: serverTimestamp() },
        { merge: true }
      );

      // scores 컬렉션에서 uploaderUid === uid 인 문서 전체 batch update
      const scoresSnap = await getDocs(
        query(collection(db, "scores"), where("uploaderUid", "==", uid))
      );
      scoresSnap.forEach((scoreDoc) => {
        batch.update(scoreDoc.ref, { uploaderNickname: trimmed });
      });

      await batch.commit();
      router.replace("/");
    } catch (err) {
      console.error("[setup-nickname] 저장 실패:", err);
      setError("저장에 실패했습니다. 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  }

  if (!uid) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-400">
        로딩 중...
      </div>
    );
  }

  return (
    <main className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="w-full max-w-sm p-8 bg-white rounded-2xl shadow-md">
        <h1 className="text-2xl font-bold text-center mb-2">닉네임 설정</h1>
        <p className="text-gray-500 text-sm text-center mb-8">
          서비스에서 사용할 닉네임을 입력해주세요.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="닉네임 (2~12자)"
            maxLength={12}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
          />

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading || !nickname.trim()}
            className="w-full py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 font-medium"
          >
            {loading ? "저장 중..." : "시작하기"}
          </button>
        </form>
      </div>
    </main>
  );
}
