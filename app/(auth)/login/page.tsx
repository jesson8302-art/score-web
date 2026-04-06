"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithGoogle, signInWithKakao, hasNickname } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function redirect(uid: string) {
    const named = await hasNickname(uid);
    router.replace(named ? "/" : "/setup-nickname");
  }

  async function handleGoogle() {
    setLoading(true);
    setError("");
    try {
      const user = await signInWithGoogle();
      await redirect(user.uid);
    } catch {
      setError("Google 로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function handleKakao() {
    setLoading(true);
    setError("");
    try {
      const user = await signInWithKakao();
      await redirect(user.uid);
    } catch {
      setError("카카오 로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="w-full max-w-sm p-8 bg-white rounded-2xl shadow-md">
        <h1 className="text-2xl font-bold text-center mb-8">로그인</h1>

        {error && (
          <p className="text-red-500 text-sm mb-4 text-center">{error}</p>
        )}

        <div className="flex flex-col gap-3">
          {/* Google */}
          <button
            onClick={handleGoogle}
            disabled={loading}
            className="flex items-center justify-center gap-2 w-full py-3 px-4 border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium"
          >
            <GoogleIcon />
            Google로 로그인
          </button>

          {/* Kakao */}
          <button
            onClick={handleKakao}
            disabled={loading}
            className="flex items-center justify-center gap-2 w-full py-3 px-4 bg-[#FEE500] rounded-xl hover:bg-yellow-400 transition-colors disabled:opacity-50 font-medium text-[#3C1E1E]"
          >
            <KakaoIcon />
            카카오로 로그인
          </button>
        </div>
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.163 6.656 3.58 9 3.58z"
      />
    </svg>
  );
}

function KakaoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="#3C1E1E">
      <path d="M9 1.5C4.858 1.5 1.5 4.134 1.5 7.374c0 2.07 1.374 3.888 3.444 4.938l-.882 3.276c-.078.288.252.522.504.354L8.55 13.8c.15.012.3.018.45.018 4.142 0 7.5-2.634 7.5-5.874S13.142 1.5 9 1.5z" />
    </svg>
  );
}
