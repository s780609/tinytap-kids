import type { ReactNode } from "react";
import { KindArt } from "@/components/toddler/counting/CountingArt";
import type { KindId } from "@/lib/counting/counting";

/** 一排一排擺東西；children(i) 畫第 i 個 */
export function Rows({ rows, size, start = 0, children }: { rows: number[]; size: number; start?: number; children: (i: number) => ReactNode }) {
  let i = start;
  const gap = Math.round(size * 0.14);
  return (
    <div className="flex flex-col items-center" style={{ gap }}>
      {rows.map((n, r) => {
        const row = Array.from({ length: n }, () => i++);
        return (
          <div key={r} className="flex justify-center" style={{ gap }}>
            {row.map((idx) => children(idx))}
          </div>
        );
      })}
    </div>
  );
}

/** 一個可以數的東西；badge 是點過之後標上去的數字 */
export function CountItem({
  kind,
  size,
  badge,
  color,
  delay,
  onTap,
}: {
  kind: KindId;
  size: number;
  badge?: number;
  color: string;
  delay: number;
  onTap?: (e: { clientX: number; clientY: number }) => void;
}) {
  const b = Math.max(26, Math.round(size * 0.4));
  const Tag = onTap ? "button" : "span";
  return (
    <Tag
      {...(onTap
        ? {
            type: "button" as const,
            onPointerDown: onTap,
            // 鍵盤按的
            onClick: (e: React.MouseEvent) => {
              if (e.detail === 0) onTap({ clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 });
            },
          }
        : {})}
      className={`relative block shrink-0 animate-bounce-in ${onTap ? "cursor-pointer active:scale-90 transition-transform" : ""}`}
      style={{ width: size, height: size, animationDelay: `${delay}s`, animationFillMode: "both" }}
    >
      {/* 數過的跳一下，還沒數的一眼看得出來 */}
      <span className={`count-art ${badge !== undefined ? "count-hop" : ""}`}>
        <KindArt id={kind} />
      </span>
      {badge !== undefined && (
        <span
          key={badge}
          className="absolute flex items-center justify-center rounded-full font-black text-white shadow animate-bounce-in"
          style={{ width: b, height: b, right: -b * 0.2, top: -b * 0.2, background: color, fontSize: b * 0.62, border: "3px solid #fff" }}
        >
          {badge}
        </span>
      )}
    </Tag>
  );
}
