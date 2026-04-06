import { auth, db } from "./firebase";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCustomToken,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";

// ── Google 로그인 ────────────────────────────────────────────────────

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  await ensureUserDoc(result.user, "google");
  return result.user;
}

// ── 카카오 로그인 ────────────────────────────────────────────────────
// 카카오 SDK가 layout에서 로드·초기화된 이후 호출해야 합니다.

export async function signInWithKakao(): Promise<User> {
  // 1) 카카오 팝업 로그인
  await new Promise<void>((resolve, reject) => {
    window.Kakao.Auth.login({ success: resolve, fail: reject });
  });

  const accessToken = window.Kakao.Auth.getAccessToken();

  // 2) 서버 Route Handler에서 토큰 검증 → Firebase Custom Token 발급
  const res = await fetch("/api/auth/kakao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken }),
  });

  if (!res.ok) {
    throw new Error(`Kakao auth failed: ${res.status}`);
  }

  const { customToken } = await res.json();

  // 3) Firebase 로그인
  const credential = await signInWithCustomToken(auth, customToken);
  await ensureUserDoc(credential.user, "kakao");
  return credential.user;
}

// ── Firestore users 문서 초기 생성 ─────────────────────────────────
// nickname이 빈 문자열이면 setup-nickname 페이지로 유도합니다.

export async function ensureUserDoc(
  user: User,
  provider: string
): Promise<void> {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      nickname: "",
      email: user.email ?? "",
      provider,
      createdAt: serverTimestamp(),
    });
  }
}

// ── 닉네임 존재 여부 확인 ───────────────────────────────────────────

export async function hasNickname(uid: string): Promise<boolean> {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() && !!snap.data()?.nickname;
}

// ── Auth 상태 구독 ──────────────────────────────────────────────────

export function onAuthChange(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}
