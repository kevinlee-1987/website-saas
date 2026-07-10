import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "..", "..");

// 纯函数单测(node 环境)。别名与 next.config.mjs / tsconfig 对齐,便于测 lib 层。
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: {
      "@site-builder/ui": path.join(root, "packages", "ui", "index.ts"),
      "@contracts": path.join(root, "contracts"),
      "@": path.join(dir, "src"),
    },
  },
});
