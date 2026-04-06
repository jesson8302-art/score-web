"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { onAuthChange, hasNickname } from "@/lib/auth";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    return onAuthChange(async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }
      const named = await hasNickname(user.uid);
      if (!named) {
        router.replace("/setup-nickname");
        return;
      }
      router.replace("/scores");
    });
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen text-gray-400">
      로딩 중...
    </div>
  );
}
