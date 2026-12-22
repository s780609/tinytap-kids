import type { ReactNode } from "react";
import type { SceneId } from "@/lib/fishing/scenes";

/** 釣魚遊戲自己畫的小圖（水桶、圖鑑、回收桶、天氣…），格子都是 48×48 */
export type FishIconId = SceneId | "bucket" | "book" | "bin" | "medal" | "chest" | "wave" | "food";

const LINE = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const SUN_RAYS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  const at = (r: number) => `${(24 + Math.cos(a) * r).toFixed(1)} ${(24 + Math.sin(a) * r).toFixed(1)}`;
  return `M${at(15.5)}L${at(20)}`;
}).join("");

const ART: Record<FishIconId, ReactNode> = {
  day: (
    <>
      <path d={SUN_RAYS} stroke="#FF8A3D" strokeWidth="4" {...LINE} />
      <circle cx="24" cy="24" r="11" fill="#FFCA3A" />
    </>
  ),
  sunset: (
    <>
      <path d="M12 30a12 12 0 0 1 24 0z" fill="#FF8A3D" />
      <path d="M24 10v4M9 17l3 3M39 17l-3 3" stroke="#FFCA3A" strokeWidth="4" {...LINE} />
      <path d="M6 33h36M13 40h22" stroke="#8465E8" strokeWidth="4" {...LINE} />
    </>
  ),
  night: (
    <>
      <path d="M31 6a18 18 0 1 0 11 27A17 17 0 0 1 31 6z" fill="#FFCA3A" />
      <circle cx="36" cy="17" r="2.6" fill="#8465E8" />
      <circle cx="43" cy="24" r="1.8" fill="#8465E8" />
    </>
  ),
  rain: (
    <>
      <path d="M14 28a8 8 0 0 1 0-16 11 11 0 0 1 21 1 7.6 7.6 0 0 1-1 15z" fill="#9FB3CF" />
      <path d="M15 34l-3 7M25 34l-3 7M35 34l-3 7" stroke="#3D8BFD" strokeWidth="4" {...LINE} />
    </>
  ),
  spring: (
    <>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx="24" cy="13" r="8" fill="#F78FB9" transform={`rotate(${a} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="6" fill="#FFCA3A" />
    </>
  ),
  autumn: (
    <>
      <path d="M24 5l5 9 8-3-2 9 9 1-7 7 3 8-10-2-4 3h-4l-4-3-10 2 3-8-7-7 9-1-2-9 8 3z" fill="#F0703A" />
      <path d="M24 20v23M24 30l7-6M24 30l-7-6" stroke="#B54A1E" strokeWidth="2.6" {...LINE} />
    </>
  ),
  winter: (
    <path
      d="M24 6v36M8.4 15l31.2 18M39.6 15L8.4 33M19 9l5 5 5-5M19 39l5-5 5 5M8 21l7-2-2-7M40 27l-7 2 2 7M40 21l-7-2 2-7M8 27l7 2-2 7"
      stroke="#4AA8E0"
      strokeWidth="3.4"
      {...LINE}
    />
  ),
  bucket: (
    <>
      <path d="M8 18C10 2 38 2 40 18" stroke="#7C89A8" strokeWidth="3" {...LINE} />
      <path d="M6 17h36l-4.5 24a4 4 0 0 1-4 3h-19a4 4 0 0 1-4-3z" fill="#3D8BFD" />
      <path d="M8.6 30.5h30.8L38 38H10z" fill="#2163C9" opacity=".45" />
      <rect x="4" y="14" width="40" height="7" rx="3.5" fill="#6FAEFF" />
    </>
  ),
  book: (
    <>
      <path d="M5 11c7-3 14-2 19 2v28c-5-4-12-5-19-2z" fill="#17A8A3" />
      <path d="M43 11c-7-3-14-2-19 2v28c5-4 12-5 19-2z" fill="#0C7A77" />
      <path d="M9 12c5-1.6 11-1 15 2v23c-4-3-10-3.6-15-2z" fill="#FFF" />
      <path d="M39 12c-5-1.6-11-1-15 2v23c4-3 10-3.6 15-2z" fill="#EAF1FB" />
      <path d="M12.5 24c2-4 6-4 8 0-2 4-6 4-8 0zm0 0l-2-3v6z" fill="#FF8A3D" />
      <path d="M29 20h6M29 25h6M29 30h4" stroke="#B9C5DB" strokeWidth="2.4" {...LINE} />
    </>
  ),
  bin: (
    <>
      <path d="M9 15h30l-3 26a4 4 0 0 1-4 3.5H16a4 4 0 0 1-4-3.5z" fill="#38B36A" />
      <rect x="5" y="9" width="38" height="8" rx="4" fill="#5FD08E" />
      <path d="M19 9V6.5A2.5 2.5 0 0 1 21.5 4h5A2.5 2.5 0 0 1 29 6.5V9" stroke="#228049" strokeWidth="3" {...LINE} />
      <path d="M19 27l5-6 5 6M24 22v14M17.5 32l2 5h9l2-5" stroke="#FFF" strokeWidth="3.2" {...LINE} />
    </>
  ),
  medal: (
    <>
      <path d="M13 4h9l5 13h-9zM35 4h-9l-5 13h9z" fill="#F2545B" />
      <circle cx="24" cy="29" r="14" fill="#FFCA3A" />
      <circle cx="24" cy="29" r="10" fill="#FFE07A" />
      <path d="M24 21.5l2.3 4.7 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z" fill="#DB9E10" />
    </>
  ),
  chest: (
    <>
      <path d="M6 22c0-9 6-13 18-13s18 4 18 13z" fill="#C98A54" />
      <rect x="6" y="22" width="36" height="18" rx="3" fill="#A0714F" />
      <path d="M6 22h36M14 11v29M34 11v29" stroke="#FFCA3A" strokeWidth="4" {...LINE} />
      <rect x="19" y="18" width="10" height="11" rx="3" fill="#FFCA3A" />
      <circle cx="24" cy="23" r="2" fill="#754E33" />
    </>
  ),
  wave: (
    <path
      d="M4 18q5-7 10 0t10 0 10 0 10 0M4 32q5-7 10 0t10 0 10 0 10 0"
      stroke="currentColor"
      strokeWidth="5"
      {...LINE}
    />
  ),
  food: (
    <>
      <circle cx="17" cy="11" r="4" fill="#A0714F" />
      <circle cx="29" cy="9" r="4" fill="#C98A54" />
      <circle cx="24" cy="17" r="4" fill="#A0714F" />
      <path d="M5 23h38a19 17 0 0 1-12 17v3H17v-3A19 17 0 0 1 5 23z" fill="#F2545B" />
      <path d="M12 30a14 12 0 0 0 6 6" stroke="#FFF" strokeOpacity=".6" strokeWidth="3" {...LINE} />
    </>
  ),
};

export function FishIcon({ id, size = 32, className = "" }: { id: FishIconId; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className={`shrink-0 ${className}`}>
      {ART[id]}
    </svg>
  );
}
