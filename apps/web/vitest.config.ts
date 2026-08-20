import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "..", "..");

// 默认 node 环境跑纯函数单测;组件测试在文件顶部用
// `// @vitest-environment jsdom` 单独切到 jsdom(见 components/**/*.test.tsx)。
// 别名与 next.config.mjs / tsconfig 对齐,便于测 lib 与组件层。
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    // packages/ui 目录下没有自己的 node_modules,vite 从那里解析 react 会失败
    // (Failed to resolve "react/jsx-dev-runtime")。统一去重到 apps/web 的那份,
    // 顺带避免测试里出现两个 React 实例导致 hooks 报错。
    dedupe: ["react", "react-dom"],
    alias: {
      react: path.join(dir, "node_modules", "react"),
      "react-dom": path.join(dir, "node_modules", "react-dom"),
      "@site-builder/ui": path.join(root, "packages", "ui", "index.ts"),
      "@contracts": path.join(root, "contracts"),
      "@": path.join(dir, "src"),
    },
  },
});
