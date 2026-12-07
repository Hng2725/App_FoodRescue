import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxy = {
    "/api": { target: env.BACKEND_PROXY_TARGET || "http://localhost:3000" },
  };
  const local = { proxy, port: 5173, strictPort: true };
  return { plugins: [react()], server: local, preview: local };
});
