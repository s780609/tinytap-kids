"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import {
  FLOOR_Y,
  createTank,
  dropFood,
  pokeTankFish,
  stepTank,
  tankFishAt,
  tankJump,
  tankScale,
  type Tank,
  type TankEvent,
} from "@/lib/fishing/aquarium";
import { bubbles, hearts, stepEffects, type Effect } from "@/lib/fishing/effects";
import { getCatchType, type CatchKind } from "@/lib/fishing/fishingLogic";
import { drawCatch } from "./CatchIcon";
import { drawEffects } from "./drawPond";

interface AquariumProps {
  fish: readonly { kind: CatchKind; cm?: number }[];
  onClose: () => void;
}

/** 點魚時的判定半徑（px） */
const POKE_RADIUS = 46;
/** 上面留給標題和按鈕的高度（px） */
const TOP = 76;

/** 依序號算出固定的亂數（0～1），裝飾的位置每次都一樣 */
const hash = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** 不會動的背景：水、光線、沙子、石頭、珊瑚 */
function paintTank(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const water = ctx.createLinearGradient(0, 0, 0, h);
  water.addColorStop(0, "#B3E5FC");
  water.addColorStop(0.5, "#4FC3F7");
  water.addColorStop(1, "#0277BD");
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, w, h);

  // 斜斜的光線
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  for (let x = -h; x < w; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 46, 0);
    ctx.lineTo(x + 46 + h * 0.18, h);
    ctx.lineTo(x + h * 0.18, h);
    ctx.fill();
  }

  // 沙子
  const sandTop = h * FLOOR_Y + 6;
  ctx.fillStyle = "#FFE0B2";
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, sandTop + 14);
  ctx.quadraticCurveTo(w * 0.25, sandTop - 12, w * 0.5, sandTop + 6);
  ctx.quadraticCurveTo(w * 0.75, sandTop + 22, w, sandTop);
  ctx.lineTo(w, h);
  ctx.fill();
  ctx.fillStyle = "#F5CBA0";
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.arc(hash(i) * w, sandTop + 22 + hash(i + 50) * (h - sandTop - 26), 2 + hash(i + 90) * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 石頭
  const rocks = Math.max(3, Math.round(w / 220));
  for (let i = 0; i < rocks; i++) {
    const x = ((i + 0.3 + hash(i + 7) * 0.4) / rocks) * w;
    const r = 20 + hash(i + 3) * 18;
    ctx.fillStyle = i % 2 === 0 ? "#90A4AE" : "#B0BEC5";
    ctx.beginPath();
    ctx.ellipse(x, sandTop + 16, r, r * 0.62, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, sandTop + 16 - r * 0.36, r * 0.28, r * 0.12, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 珊瑚：幾根圓頭的枝
  const corals = Math.max(2, Math.round(w / 300));
  ctx.lineCap = "round";
  for (let i = 0; i < corals; i++) {
    const x = ((i + 0.75) / corals) * w - 30;
    const y = sandTop + 14;
    ctx.strokeStyle = i % 2 === 0 ? "#FF8A80" : "#F48FB1";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 46);
    ctx.moveTo(x, y - 18);
    ctx.quadraticCurveTo(x - 20, y - 22, x - 22, y - 44);
    ctx.moveTo(x, y - 26);
    ctx.quadraticCurveTo(x + 20, y - 30, x + 20, y - 56);
    ctx.stroke();
  }
}

/** 會搖的水草 */
function drawWeeds(ctx: CanvasRenderingContext2D, w: number, h: number, time: number) {
  const n = Math.max(4, Math.round(w / 160));
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.2 + hash(i + 20) * 0.5) / n) * w;
    const base = h * FLOOR_Y + 22;
    const tall = 70 + hash(i + 30) * 60;
    const sway = Math.sin(time * 1.1 + i * 1.7) * 16;
    ctx.strokeStyle = i % 2 === 0 ? "#2E7D32" : "#43A047";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + sway * 0.6, base - tall * 0.55, x + sway, base - tall);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 10, base);
    ctx.quadraticCurveTo(x + 10 - sway * 0.5, base - tall * 0.4, x + 14 - sway * 0.8, base - tall * 0.7);
    ctx.stroke();
  }
}

/**
 * 水族箱：水桶裡的魚在玻璃缸裡游來游去。點魚會跳起來並說出名字；
 * 點水（或按「餵魚」）會撒飼料，魚游過去吃、冒愛心，吃多了會長大一點。
 */
export default function Aquarium({ fish, onClose }: AquariumProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tankRef = useRef<Tank | null>(null);
  const effectsRef = useRef<Effect[]>([]);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  /** 一打開時水桶裡的魚（之後水桶不會變，不用跟著重建） */
  const fishRef = useRef(fish);
  const [fed, setFed] = useState(0);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tank = createTank(fishRef.current);
    tankRef.current = tank;
    const backdrop = document.createElement("canvas");
    const events: TankEvent[] = [];
    const size = sizeRef.current;

    const resize = () => {
      const w = wrapper.clientWidth;
      const h = wrapper.clientHeight;
      if (w < 40 || h < 40) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.w = w;
      size.h = h;
      size.dpr = dpr;
      canvas.width = backdrop.width = Math.round(w * dpr);
      canvas.height = backdrop.height = Math.round(h * dpr);
      const bctx = backdrop.getContext("2d");
      if (bctx) {
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintTank(bctx, w, h);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapper);

    let last = 0;
    let time = 0;
    let bubbleIn = 0.5;
    let eaten = 0;
    let anim = 0;
    const loop = (now: number) => {
      const { w, h, dpr } = size;
      if (w > 0) {
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        time += dt;
        const effects = effectsRef.current;
        // 魚游的範圍：標題下面到沙地
        const top = TOP;
        const span = h - top;
        const px = (x: number) => x * w;
        const py = (y: number) => top + y * span;

        stepTank(tank, dt, Math.random, events);
        for (const ev of events) {
          effects.push(...hearts(px(ev.fish.x), py(ev.fish.y) - 30));
          audioManager.pop();
          eaten++;
          // 每吃五顆說一次，不要吵
          if (eaten % 5 === 1) audioManager.speak("好好吃");
        }
        events.length = 0;

        // 缸底偶爾冒泡泡
        bubbleIn -= dt;
        if (bubbleIn <= 0) {
          bubbleIn = 0.5 + Math.random() * 0.9;
          const b = bubbles(Math.random() * w, h - 30, 2);
          for (const e of b) {
            e.life = 3 + Math.random() * 2;
            e.vy = -(60 + Math.random() * 50);
            e.size += 2;
          }
          effects.push(...b);
        }
        stepEffects(effects, dt);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.drawImage(backdrop, 0, 0, w, h);
        drawWeeds(ctx, w, h, time);

        // 飼料
        ctx.fillStyle = "#8D6E63";
        ctx.beginPath();
        for (const p of tank.food) {
          const x = px(p.x) + Math.sin(time * 3 + p.id) * 3;
          const y = py(p.y);
          ctx.moveTo(x + 5, y);
          ctx.arc(x, y, 5, 0, Math.PI * 2);
        }
        ctx.fill();

        // 魚：圖本來面朝左，往右游時翻面
        const unit = Math.max(1, Math.min(1.5, Math.min(w, h) / 420));
        for (const f of tank.fish) {
          const type = getCatchType(f.kind);
          const bob = f.floor ? 0 : Math.sin(f.phase) * 0.012;
          const x = px(f.x);
          const y = py(f.y + bob - tankJump(f));
          const s = Math.min(130, type.size * unit * 1.15 * tankScale(f));
          const flip = f.dir === 1 && f.kind !== "treasure";
          if (f.jumpT !== undefined) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.sin(f.jumpT * Math.PI) * (flip ? 0.5 : -0.5));
            drawCatch(ctx, f.kind, 0, 0, s, flip, type.glow);
            ctx.restore();
          } else {
            drawCatch(ctx, f.kind, x, y, s, flip, type.glow);
          }
        }
        drawEffects(ctx, effects);
      }
      anim = requestAnimationFrame(loop);
    };
    anim = requestAnimationFrame(loop);

    const onVisibility = () => {
      if (!document.hidden) last = 0;
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(anim);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  /** 在畫面上的 x（px）撒一把飼料 */
  const feedAt = (x: number) => {
    const tank = tankRef.current;
    const { w } = sizeRef.current;
    if (!tank || w <= 0) return;
    if (dropFood(tank, x / w) > 0) {
      audioManager.bubble();
      setFed((n) => n + 1);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const tank = tankRef.current;
    const { w, h } = sizeRef.current;
    if (!tank || w <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const span = h - TOP;
    const hit = tankFishAt(tank, x / w, (y - TOP) / span, POKE_RADIUS / span, w / span);
    if (hit) {
      // 點到魚：跳起來、說出名字
      if (pokeTankFish(hit)) {
        effectsRef.current.push(...bubbles(x, y, 5));
        audioManager.bubble();
        audioManager.speak(getCatchType(hit.kind).label);
      }
      return;
    }
    feedAt(x);
  };

  return (
    <div ref={wrapperRef} className="fixed inset-0 z-50 overflow-hidden bg-[#4FC3F7]" style={{ touchAction: "none" }}>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" onPointerDown={onPointerDown} />

      {fish.length === 0 && (
        <p className="absolute inset-0 flex items-center justify-center text-white text-2xl font-black pointer-events-none">
          水族箱空空的，先去釣魚吧！
        </p>
      )}

      <div className="absolute top-5 left-0 right-0 text-center pointer-events-none">
        <span className="bg-white/85 rounded-2xl px-4 py-2 text-xl font-black text-[#0288D1] shadow">
          🐠 我的水族箱
        </span>
      </div>
      {fish.length > 0 && fed === 0 && (
        <p className="absolute top-[72px] left-0 right-0 text-center pointer-events-none">
          <span className="bg-white/80 rounded-full px-3 py-1 text-sm font-black text-[#EF6C00] shadow animate-bounce-in inline-block">
            點一下水面就可以餵魚 👆
          </span>
        </p>
      )}
      {/* 餵魚：不會瞄準的小小孩按這顆也可以 */}
      <button
        type="button"
        aria-label="餵魚"
        onClick={() => feedAt((0.2 + Math.random() * 0.6) * sizeRef.current.w)}
        className="absolute left-4 bottom-4 h-16 px-4 rounded-2xl bg-[#FFF8E1] border-4 border-[#FFB74D] shadow-lg text-lg font-black text-[#EF6C00] active:scale-90 transition-transform select-none"
      >
        🥣 餵魚
      </button>
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 w-14 h-14 rounded-full bg-white/85 shadow text-2xl font-black text-gray-500 active:scale-90 transition-transform"
        aria-label="關閉水族箱"
      >
        ✕
      </button>
    </div>
  );
}
