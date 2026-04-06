import type { Metadata } from "next";
import "./globals.css";
import KakaoInit from "@/components/KakaoInit";

export const metadata: Metadata = {
  title: "Score Web",
  description: "Score management application",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        <KakaoInit />
        {children}
      </body>
    </html>
  );
}
