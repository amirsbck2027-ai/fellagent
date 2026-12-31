import { defineConfig } from "vite";
export default defineConfig({ define: { __V__: JSON.stringify((process.env.GITHUB_SHA ?? "local").slice(0, 7)) }, oxc: { jsx: { runtime: "automatic", importSource: "preact" } }, build: { target: "safari16", assetsInlineLimit: 0 } });
