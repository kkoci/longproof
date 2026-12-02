import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// From the create-qorechain-dapp viem-wagmi template: the public REST APIs send
// no CORS headers, so the dev/preview server forwards /lcd-testnet to them
// (used to read the connected account's EVM window).
const rest = (target: string) => ({
  target,
  changeOrigin: true,
  rewrite: (p: string) => p.replace(/^\/lcd-(testnet|mainnet)/, ""),
});
const proxy = {
  "/lcd-testnet": rest("https://api-testnet.qore.host"),
  "/lcd-mainnet": rest("https://api.qore.host"),
};

export default defineConfig(({ command, isPreview }) => ({
  base: command === "serve" && !isPreview ? "/" : "/longproof/",
  plugins: [react()],
  server: { port: 5173, proxy, fs: { allow: [".."] } },
}));
