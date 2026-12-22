"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSettings } from "@/lib/settings/SettingsContext";
import HoldButton from "@/components/ui/HoldButton";
import { ToyButton } from "@/components/ui/kit";

const EXTEND_MINUTES = 5;

/** 休息提醒：玩了家長設定的時間就蓋住畫面。要再玩得由大人按住按鈕 */
export default function TimerOverlay() {
  const { settings } = useSettings();
  const pathname = usePathname();
  const router = useRouter();
  const running = settings.timerEnabled && pathname !== "/";
  if (!running) return null;
  // 改了分鐘數就重新計時
  return <Countdown key={settings.timerMinutes} minutes={settings.timerMinutes} onStop={() => router.push("/")} />;
}

function Countdown({ minutes, onStop }: { minutes: number; onStop: () => void }) {
  const [show, setShow] = useState(false);
  const [left, setLeft] = useState(minutes);

  useEffect(() => {
    if (show) return;
    const id = setTimeout(() => setShow(true), left * 60 * 1000);
    return () => clearTimeout(id);
  }, [show, left]);

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/85 p-4" role="dialog" aria-label="休息時間">
      <div className="text-center text-white max-w-sm">
        <svg viewBox="0 0 120 100" className="w-40 mx-auto" aria-hidden>
          <path d="M74 14a36 36 0 1 0 28 58A40 40 0 0 1 74 14z" fill="#FFCA3A" />
          <path d="M44 54q6 5 12 0M66 62q6 5 12 0M56 72q5 4 10 1" stroke="#7A5200" strokeWidth="3" strokeLinecap="round" fill="none" />
          <g fill="#fff">
            <circle cx="96" cy="24" r="3" />
            <circle cx="16" cy="30" r="2.4" />
            <circle cx="108" cy="46" r="2" />
          </g>
        </svg>
        <h2 className="mt-3 text-4xl font-black">該休息囉！</h2>
        <p className="mt-2 text-lg font-bold opacity-80">看看遠方，喝口水，等一下再來玩。</p>
        <div className="mt-6 flex items-center justify-center gap-5">
          <ToyButton
            tone="yellow"
            size="lg"
            onClick={() => {
              setShow(false);
              onStop();
            }}
          >
            好，休息
          </ToyButton>
          <HoldButton
            onHold={() => {
              setLeft(EXTEND_MINUTES);
              setShow(false);
            }}
            label={`大人按住，再玩 ${EXTEND_MINUTES} 分鐘`}
            hint="大人按住"
            hintSide="left"
          >
            <span className="text-lg font-black">+{EXTEND_MINUTES}</span>
          </HoldButton>
        </div>
        <p className="mt-4 text-sm font-bold opacity-70">大人按住 +{EXTEND_MINUTES}，可以再玩 {EXTEND_MINUTES} 分鐘</p>
      </div>
    </div>
  );
}
