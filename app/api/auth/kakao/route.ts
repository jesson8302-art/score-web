import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/firebaseAdmin";

export async function POST(req: NextRequest) {
  try {
    const { accessToken } = await req.json();

    if (!accessToken) {
      return NextResponse.json(
        { error: "accessToken이 필요합니다." },
        { status: 400 }
      );
    }

    // 1) 카카오 액세스 토큰으로 사용자 정보 조회
    const kakaoRes = await fetch("https://kapi.kakao.com/v2/user/me", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
    });

    if (!kakaoRes.ok) {
      return NextResponse.json(
        { error: "유효하지 않은 카카오 토큰입니다." },
        { status: 401 }
      );
    }

    const kakaoUser = await kakaoRes.json();

    // 2) Firebase UID를 "kakao:{kakaoId}" 형태로 통일
    const uid = `kakao:${kakaoUser.id}`;
    const email: string | undefined = kakaoUser.kakao_account?.email;
    const displayName: string | undefined =
      kakaoUser.kakao_account?.profile?.nickname;

    // 3) Firebase Auth에 유저가 없으면 생성
    const adminAuth = getAdminAuth();
    try {
      await adminAuth.getUser(uid);
    } catch {
      await adminAuth.createUser({ uid, ...(email && { email }), ...(displayName && { displayName }) });
    }

    // 4) Custom Token 발급 후 반환
    const customToken = await adminAuth.createCustomToken(uid);
    return NextResponse.json({ customToken });
  } catch (err) {
    console.error("[/api/auth/kakao] error:", err);
    return NextResponse.json(
      { error: "인증 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
