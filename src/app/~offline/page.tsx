"use client";

import { ToyButton } from "@/components/ui/kit";

export default function OfflinePage() {
  return (
    <div className="flex h-dvh flex-col items-center justify-center p-8 text-center">
      <svg viewBox="0 0 120 90" className="w-44" aria-hidden>
        <path d="M30 70a20 20 0 0 1 2-40 30 30 0 0 1 56-4 22 22 0 0 1 4 44z" fill="#fff" />
        <path d="M46 46q4-5 8 0M66 46q4-5 8 0M53 60q7-6 14 0" fill="none" stroke="#24305E" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
      <h1 className="mt-4 text-3xl font-black">現在沒有網路</h1>
      <p className="mt-2 mb-7 text-lg font-bold opacity-75 text-pretty">連上網路打開一次，之後沒有網路也能玩。</p>
      <ToyButton tone="blue" size="lg" icon="restart" onClick={() => window.location.reload()}>
        再試一次
      </ToyButton>
    </div>
  );
}
