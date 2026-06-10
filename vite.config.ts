import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "security-policy",
      transformIndexHtml(_html, context) {
        const development = Boolean(context.server);
        const policy = development
          ? "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' ws:; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'"
          : "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'; frame-ancestors 'none'";
        return [{
          tag: "meta",
          attrs: {
            "http-equiv": "Content-Security-Policy",
            content: policy
          },
          injectTo: "head-prepend"
        }];
      }
    }
  ],
  base: "./",
  build: {
    target: "es2022",
    sourcemap: false
  }
});
