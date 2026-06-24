import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..", "..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow an isolated build dir (e.g. CI / verify build) so it never clobbers a
  // running dev server's .next. Unset -> default ".next".
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  webpack(config) {
    // Resolve workspace-style imports without a real package manager workspace.
    config.resolve.alias = {
      ...config.resolve.alias,
      "@site-builder/ui": path.join(root, "packages", "ui", "index.ts"),
      "@contracts": path.join(root, "contracts"),
      "@": path.join(__dirname, "src"),
    };
    return config;
  },
};

export default nextConfig;
