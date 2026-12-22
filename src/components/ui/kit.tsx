"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, Star, type IconName } from "@/components/ui/icons";
import { toneVars, type Tone } from "@/components/ui/tones";

/**
 * 全部遊戲共用的介面元件。外觀寫在 globals.css 的「共用介面」段落：
 * 會按下去的東西都有厚度（.toy），按了真的會沉下去。
 */

interface ToyButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  /** md 給一般按鈕、lg 給「開始」這種主要按鈕 */
  size?: "md" | "lg";
  icon?: IconName;
}

export function ToyButton({ tone = "white", size = "md", icon, className = "", style, children, ...rest }: ToyButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      style={{ ...toneVars(tone), ...style }}
      className={`toy inline-flex items-center justify-center gap-2 font-black ${
        size === "lg" ? "rounded-3xl px-7 min-h-16 text-2xl" : "rounded-2xl px-4 min-h-12 text-base"
      } ${className}`}
    >
      {icon && <Icon name={icon} size={size === "lg" ? 28 : 22} />}
      {children}
    </button>
  );
}

interface RoundButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 只有圖示，一定要有說明文字給螢幕報讀 */
  label: string;
  icon: IconName;
  tone?: Tone;
}

/** 遊戲畫面角落的圓鈕（暫停、音量…），跟返回鍵一樣大 */
export function RoundButton({ label, icon, tone = "white", className = "", style, ...rest }: RoundButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      style={{ ...toneVars(tone), ...style }}
      className={`toy shrink-0 w-14 h-14 rounded-full flex items-center justify-center ${className}`}
    >
      <Icon name={icon} size={26} />
    </button>
  );
}

export interface SegmentOption<T extends string | number> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

/** 幾個選一個（難度、玩法、片數）。放不下會自己換行，每一格一樣寬 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  tone = "blue",
  dark = false,
}: {
  /** 這一組在選什麼 */
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  tone?: Tone;
  dark?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`segmented ${dark ? "segmented-dark" : ""}`} style={toneVars(tone)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className="segment"
            data-on={on || undefined}
          >
            {o.icon}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * 遊戲的選單頁（選關卡、選難度…）。直向：標題 → 選項 → 內容，一起捲動；
 * 手機橫向：標題和選項固定在左邊，內容在右邊自己捲，關卡不會被擠到畫面外。
 * 返回鍵由頁面自己放，這裡會在左上角留位子。
 */
export function MenuShell({
  title,
  hint,
  scene = "meadow",
  right,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  scene?: "meadow" | "sea" | "sunset" | "kitchen" | "night";
  /** 標題列右邊的小東西（存錢筒、星星數） */
  right?: ReactNode;
  /** 標題底下的選項與主要按鈕 */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={`menu-shell scene-${scene} ${children ? "" : "menu-shell-solo"}`}>
      <div className="menu-side">
        <header className="menu-head">
          <div className="min-w-0 flex-1">
            <h1 className="text-[1.75rem] leading-tight font-black truncate">{title}</h1>
            {hint && <p className="text-sm font-bold opacity-70 text-pretty leading-snug">{hint}</p>}
          </div>
          {right}
        </header>
        {aside && <div className="menu-aside">{aside}</div>}
      </div>
      {children && <main className="menu-main">{children}</main>}
    </div>
  );
}

/** 蓋在畫面上的紙卡（說明、圖鑑、選關卡）。點外面或右上角關掉。直接掛在 body 底下，不會被遊戲的圖層壓住 */
export function Sheet({
  title,
  onClose,
  dark = false,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  dark?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 p-3"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`sheet ${dark ? "sheet-dark" : ""} ${wide ? "max-w-3xl" : "max-w-md"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 pl-5 pr-3 pt-3 pb-2">
          <h2 className="flex-1 text-2xl font-black">{title}</h2>
          <RoundButton label="關閉" icon="close" tone={dark ? "night" : "white"} onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-5 pb-5 pt-1">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/** 一局結束的卡片：星星一顆一顆蓋上去、一句話、下一步 */
export function ResultCard({
  title,
  message,
  stars,
  of = 3,
  art,
  dark = false,
  children,
  actions,
}: {
  title: string;
  message?: ReactNode;
  /** 不給就不顯示星星 */
  stars?: number;
  of?: number;
  /** 標題上面的圖 */
  art?: ReactNode;
  dark?: boolean;
  /** 成績之類的細節 */
  children?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink/45 p-3" role="dialog" aria-label={title}>
      <div className={`sheet result-card ${dark ? "sheet-dark" : ""} max-w-md animate-celebrate`}>
        {(art || stars !== undefined) && (
          <div className="result-art">
            {art}
            {stars !== undefined && (
              <div className="flex justify-center items-end gap-1" role="img" aria-label={`${stars} / ${of} 顆星`}>
                {Array.from({ length: of }, (_, i) => (
                  <span key={i} className={i < stars ? "star-stamp" : ""} style={{ animationDelay: `${0.35 + i * 0.28}s` }}>
                    <Star on={i < stars} size={i === (of - 1) / 2 ? 76 : 60} />
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="result-body">
          <div className="result-text min-h-0 overflow-y-auto">
            <h2 className="text-3xl font-black leading-tight text-balance">{title}</h2>
            {message && <p className="mt-1 text-lg font-bold opacity-75 text-pretty">{message}</p>}
            {children && <div className="mt-3">{children}</div>}
          </div>
          {/* 內容再長，按鈕也固定在卡片底部 */}
          <div className="result-actions shrink-0 pt-4 flex flex-wrap justify-center gap-3">{actions}</div>
        </div>
      </div>
    </div>
  );
}
