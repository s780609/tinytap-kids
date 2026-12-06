import { randomUUID } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import withSerwistInit from "@serwist/next";

/** 掃描 src/app 底下所有頁面的路徑（略過動態路由，route group 不算進網址） */
function appRoutes(dir = "src/app", base = ""): string[] {
  const routes = existsSync(join(dir, "page.tsx")) ? [base || "/"] : [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith("[") || entry.name.startsWith("_")) continue;
    const segment = entry.name.startsWith("(") ? "" : `/${entry.name}`;
    routes.push(...appRoutes(join(dir, entry.name), base + segment));
  }
  return routes;
}

/**
 * 內容安全政策：遊戲不連任何外部網站，全部只允許自己的網域。
 * - script／style 的 'unsafe-inline'：Next.js 頁面本身有 inline script，沒用 nonce 時一定要開
 * - 'unsafe-eval' 只在開發模式開（React 開發版需要）
 * - img 的 data:／blob:：畫畫板縮圖、魚餌圖示都是 data URL
 */
const isDev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob: data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // 不讓別的網站把遊戲嵌進 iframe（點擊劫持）；frame-ancestors 的舊瀏覽器備援
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // 用不到的裝置權限一律關掉
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

/** 每次 build 換一個版本號，頁面更新後 Service Worker 會重新下載 */
const pageRevision = randomUUID();

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  register: true,
  reloadOnOnline: true,
  // 安裝時就預先快取所有遊戲頁面，飛機上等沒網路的地方，沒打開過的遊戲也能玩。
  // 用追加的方式：若改傳 additionalPrecacheEntries，Serwist 就不會再快取 public/ 底下的音效與圖示。
  manifestTransforms: [
    (entries) => ({
      manifest: [
        ...entries,
        ...appRoutes().map((url) => ({ url, revision: pageRevision, size: 0 })),
      ],
      warnings: [],
    }),
  ],
});

export default withSerwist({
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Service Worker 不能被快取，否則部署新版後使用者會卡在舊版
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
});
