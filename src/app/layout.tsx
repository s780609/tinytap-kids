import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SettingsProvider } from "@/lib/settings/SettingsContext";
import TimerOverlay from "@/components/ui/TimerOverlay";
import RegisterSW from "@/components/ui/RegisterSW";
import KeepAwake from "@/components/ui/KeepAwake";

export const metadata: Metadata = {
  title: "TinyTap 兒童樂園",
  description: "專為幼兒設計的安全觸控遊戲 App",
  applicationName: "TinyTap 兒童樂園",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TinyTap 兒童樂園",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#8ED1FF",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  // 畫面鋪滿到瀏海與手勢列底下，HUD 再用 --sat／--sab 等變數往內推
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-TW" className="h-full">
      <head>
        <link rel="icon" href="/icons/favicon.ico" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="preload" href="/fonts/tinytap-black.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col">
        <SettingsProvider>
          {children}
          <TimerOverlay />
          <KeepAwake />
          <RegisterSW />
        </SettingsProvider>
      </body>
    </html>
  );
}
