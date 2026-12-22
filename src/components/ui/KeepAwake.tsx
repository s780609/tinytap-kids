"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** 多久沒人碰就放手，讓手機照平常自己變暗（放在沙發上忘記關也不會耗光電） */
const IDLE_MS = 3 * 60 * 1000;

/** 玩遊戲的時候螢幕不要自己變暗；離開遊戲、切到背景或沒人玩就恢復 */
export default function KeepAwake() {
  const pathname = usePathname();
  const playing = pathname.split("/").filter(Boolean).length > 1;

  useEffect(() => {
    if (!playing || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let ended = false;
    let idle: ReturnType<typeof setTimeout>;

    const release = () => {
      lock?.release().catch(() => {});
      lock = null;
    };
    const touch = async () => {
      clearTimeout(idle);
      idle = setTimeout(release, IDLE_MS);
      if (asking || (lock && !lock.released) || document.visibilityState !== "visible") return;
      asking = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (ended) release();
      } catch {
        // 省電模式等情況會被拒絕，不影響遊戲
      }
      asking = false;
    };

    touch();
    window.addEventListener("pointerdown", touch, true);
    return () => {
      ended = true;
      clearTimeout(idle);
      window.removeEventListener("pointerdown", touch, true);
      release();
    };
  }, [playing]);

  return null;
}
