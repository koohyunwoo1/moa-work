import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 개발 중에는 /api 를 백엔드(5200)로 넘김 → 배포 때와 같은 주소 구조 (CORS 불필요)
export default defineConfig({
  plugins: [react()],
  // 문서 편집기(약 1MB)는 문서를 열 때만 따로 불러오므로 경고 기준을 올림
  build: { chunkSizeWarningLimit: 1100 },
  server: {
    proxy: { "/api": "http://127.0.0.1:5200" },
  },
});
