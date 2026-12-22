"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, Stars } from "@/components/ui/icons";
import { MenuShell, Segmented, Sheet, ToyButton } from "@/components/ui/kit";
import type { Tone } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";

/**
 * 四款懷舊遊戲共用的開始畫面：映像管裡是遊戲的真實畫面、難度、最高紀錄、大大的「開始」，
 * 說明收在「怎麼玩」。直拿由上往下排；手機橫拿時選項在左邊、畫面與關卡在右邊。
 */

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** 畫一次就好的小畫布（關卡縮圖、道具圖）；draw 換了才重畫 */
export function PixelCanvas({ width, height, draw, className = "", smooth = false }: {
  width: number;
  height: number;
  draw: Draw;
  className?: string;
  smooth?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = smooth;
    draw(ctx, width, height);
  }, [width, height, draw, smooth]);
  return <canvas ref={ref} className={`block ${className}`} style={smooth ? undefined : { imageRendering: "pixelated" }} aria-hidden />;
}

export interface HelpItem {
  art: ReactNode;
  text: string;
}

export interface DifficultyChoice<D extends string> {
  value: D;
  onChange: (d: D) => void;
  options: readonly { value: D; label: string; desc: string }[];
}

interface RetroMenuProps<D extends string> {
  title: string;
  hint: string;
  /** 映像管裡的畫面 */
  screen: ReactNode;
  /** 映像管旁邊的大字與紀錄 */
  headline: string;
  facts: ReactNode;
  difficulty?: DifficultyChoice<D>;
  startLabel: string;
  startTone: Tone;
  startDisabled?: boolean;
  onStart: () => void;
  help: readonly HelpItem[];
  /** 「怎麼玩」旁邊的其他按鈕 */
  extra?: ReactNode;
  /** 底下（橫拿在右邊）的關卡或商店 */
  children: ReactNode;
}

export default function RetroMenu<D extends string>(p: RetroMenuProps<D>) {
  const [helpOpen, setHelpOpen] = useState(false);
  const hero = (
    <div className="retro-hero">
      <div className="retro-crt">{p.screen}</div>
      <div className="min-w-0 flex-1">
        <div className="text-xl font-black leading-tight text-balance">{p.headline}</div>
        <div className="mt-2 flex max-w-xs flex-col gap-1.5 text-base font-bold tabular-nums">{p.facts}</div>
      </div>
    </div>
  );
  const diff = p.difficulty;
  return (
    <div className="fixed inset-0 z-20">
      <MenuShell
        title={p.title}
        hint={p.hint}
        scene="night"
        aside={
          <>
            {/* 位置用 CSS 切換（.retro-hero-*），橫拿時一打開就在對的地方，不會跳一下 */}
            <div className="retro-hero-tall">{hero}</div>
            {diff && (
              <div>
                <Segmented
                  label="難度"
                  dark
                  tone="blue"
                  options={diff.options}
                  value={diff.value}
                  onChange={(d) => {
                    diff.onChange(d);
                    audioManager.pop();
                  }}
                />
                <p className="mt-1.5 px-1 text-sm font-bold text-white/75">{diff.options.find((o) => o.value === diff.value)?.desc}</p>
              </div>
            )}
            <ToyButton tone={p.startTone} size="lg" icon="play" disabled={p.startDisabled} onClick={p.onStart} className="w-full">
              {p.startLabel}
            </ToyButton>
            <div className="flex gap-2.5">
              <ToyButton tone="night" icon="help" onClick={() => setHelpOpen(true)} className="flex-1">
                怎麼玩
              </ToyButton>
              {p.extra}
            </div>
          </>
        }
      >
        <div className="retro-hero-wide">{hero}</div>
        {p.children}
      </MenuShell>
      {helpOpen && (
        <TopSheet title="怎麼玩" onClose={() => setHelpOpen(false)}>
          <HelpList items={p.help} />
        </TopSheet>
      )}
    </div>
  );
}

/** 放到最外層的紙卡：遊戲自己是一層，不搬出去的話返回鍵會蓋在紙卡標題上 */
export function TopSheet({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <Sheet title={title} dark wide={wide} onClose={onClose}>
      {children}
    </Sheet>,
    document.body
  );
}

export function HelpList({ items }: { items: readonly HelpItem[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((it) => (
        <li key={it.text} className="flex items-center gap-3 rounded-2xl bg-white/8 p-2 pr-3">
          <span className="retro-help-art">{it.art}</span>
          <span className="text-base font-bold leading-snug">{it.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** 開始畫面的一行紀錄：圖示、說明、數字 */
export function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-center gap-2 leading-tight">
      <span className="flex w-5 shrink-0 justify-center text-[#FFCA3A]">{icon}</span>
      <span className="text-white/75">{label}</span>
      <span className="ml-auto font-black">{value}</span>
    </div>
  );
}

export interface StageCell {
  n: number;
  name: string;
  thumb: ReactNode;
  /** 不給就不顯示星星 */
  stars?: number;
  boss?: boolean;
}

/**
 * 選關卡：每關都看得到地圖長什麼樣子。點一下選起來，再點一次直接開始；
 * 還沒玩到的關卡是鎖住的。
 */
export function StageGrid({ title, note, cells, unlocked, chosen, onPick, onStart }: {
  title: string;
  note?: string;
  cells: readonly StageCell[];
  unlocked: number;
  chosen: number;
  onPick: (n: number) => void;
  onStart: (n: number) => void;
}) {
  return (
    <section aria-label={title}>
      <h2 className="text-lg font-black leading-tight">{title}</h2>
      {note && <p className="text-sm font-bold text-white/70">{note}</p>}
      <div className="retro-stages mt-2">
        {cells.map((c) => {
          const locked = c.n > unlocked;
          const on = c.n === chosen;
          return (
            <button
              key={c.n}
              type="button"
              disabled={locked}
              aria-pressed={on}
              aria-label={`第 ${c.n} 關 ${locked ? "還沒玩到" : c.name}${c.boss ? "，大魔王關" : ""}${c.stars !== undefined && !locked ? `，${c.stars} 顆星` : ""}`}
              onClick={() => {
                if (on) return onStart(c.n);
                audioManager.pop();
                onPick(c.n);
              }}
              className="retro-stage"
              data-on={on || undefined}
              data-boss={c.boss || undefined}
            >
              <span className="retro-stage-thumb">
                {!locked && c.thumb}
                {locked && <Icon name="lock" size={30} />}
                {on && (
                  <span className="retro-stage-go">
                    <Icon name="play" size={22} />
                    開始
                  </span>
                )}
              </span>
              <span className="flex w-full items-center justify-between gap-1 px-1.5 py-1">
                <span className="text-lg font-black leading-none">{c.n}</span>
                {c.stars !== undefined && !locked && <Stars n={c.stars} size={17} />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
