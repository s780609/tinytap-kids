"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { listenForInstall } from "@/lib/utils/install";

/** 選單頁最多一層（/、/baby），再深就是正在玩遊戲 */
const inGame = (path: string) => path.split("/").filter(Boolean).length > 1;

export default function RegisterSW() {
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const updateReady = useRef(false);

  useEffect(() => {
    pathRef.current = pathname;
    // 玩到一半時下載好的新版，等回到選單再換
    if (updateReady.current && !inGame(pathname)) window.location.reload();
  }, [pathname]);

  useEffect(() => listenForInstall(), []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // 頁面都預先快取了，部署新版後這次打開的還是舊頁面；
    // 新的 Service Worker 接手時重新載入一次，才不用手動重新整理兩次。
    // 第一次安裝（原本沒有 controller）不重新載入。
    const onChange = () => {
      if (updateReady.current) return;
      updateReady.current = true;
      if (!inGame(pathRef.current)) window.location.reload();
    };
    const hadController = !!navigator.serviceWorker.controller;
    if (hadController) navigator.serviceWorker.addEventListener("controllerchange", onChange);
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
      console.log("SW registration failed:", err);
    });
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);

  return null;
}
