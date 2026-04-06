import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// 모듈 로드 시 즉시 초기화하면 Next.js 빌드(페이지 수집) 단계에서
// 환경변수 없이 실행되어 에러 발생 → 호출 시점에 lazy 초기화
function initAdmin() {
  if (getApps().length > 0) return getApps()[0];

  return initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // .env의 줄바꿈 이스케이프(\n)를 실제 줄바꿈으로 변환
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
}

export function getAdminAuth() {
  return getAuth(initAdmin());
}

export function getAdminDb() {
  return getFirestore(initAdmin());
}
