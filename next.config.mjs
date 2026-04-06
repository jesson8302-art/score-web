import { copyFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// pdfjs-dist v5 worker(ESM 문법 포함)를 public/ 에 복사 → webpack/Terser 처리 완전 우회
// 빌드/dev 서버 시작 시 실행되어 /pdf.worker.mjs 로 정적 서빙됨
try {
  mkdirSync(join(__dirname, "public"), { recursive: true });
  copyFileSync(
    join(__dirname, "node_modules/pdfjs-dist/build/pdf.worker.mjs"),
    join(__dirname, "public/pdf.worker.mjs")
  );
} catch {}

/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // pdfjs-dist canvas 의존성 무시 (Node.js canvas 없어도 됨)
    config.resolve.alias.canvas = false;
    return config;
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
        ],
      },
    ]
  },
}

export default nextConfig