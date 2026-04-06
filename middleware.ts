import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// /share/* 는 로그인 없이 접근 가능 (나머지는 클라이언트에서 Firebase Auth가 처리)
export function middleware(request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api).*)",
  ],
};
