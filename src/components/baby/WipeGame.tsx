"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import { HIDERS, pickHider } from "@/lib/peekaboo/peekaboo";
import { clearedRatio, createGrid, regionRatio, wipeLine, type WipeGrid } from "@/lib/wipe/wipeGrid";
import { COVER_FLECKS, PEEK_RATIO, WIPE_SCENES, faceBox, nextScene } from "@/lib/wipe/wipeScenes";
import { HiderArt, callHider } from "./HiderArt";
import ParticleCanvas from "./ParticleCanvas";
import { COVER_SOUND, paintCover } from "./wipeCovers";
import { babySfx } from "./babySfx";

/** 手指擦的粗細（半徑，CSS px） */
const BRUSH = 38;
const CELL = 24;
/** 擦掉這麼多就算擦乾淨 */
const DONE_RATIO = 0.65;
/** 擦乾淨之後動物出來玩多久（每摸一下延長一點） */
const REVEAL_MS = 3200;
/** 最多玩多久就換下一張，寶寶一直摸也會看到新的 */
const REVEAL_MAX_MS = 9000;
/** 起霧的淡入時間：完全蓋住後才換下一張圖 */
const FOG_FADE_MS = 600;
/** 碎屑最短間隔（毫秒），多指一起擦也不會太多 */
const FLECK_GAP_MS = 90;
/** canvas 解析度上限：遮蓋物本來就糊糊的，舊手機少畫一半以上的像素 */
const MAX_DPR = 1.5;

const HOP: Keyframe[] = [
  { transform: "translateY(0) scale(1)" },
  { transform: "translateY(-14%) scale(1.08, 0.94)", offset: 0.4 },
  { transform: "translateY(0) scale(1)" },
];
const SWAY: Keyframe[] = [{ transform: "rotate(-5deg)" }, { transform: "rotate(5deg)" }];
const SPIN: Keyframe[] = [
  { transform: "scale(1) rotate(0)" },
  { transform: "scale(1.35) rotate(-20deg)", offset: 0.4 },
  { transform: "scale(1) rotate(0)" },
];

interface Segment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export default function WipeGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const gridRef = useRef<WipeGrid | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  /** 這一格還沒畫的擦拭線段：pointermove 只記下來，下一個畫面一次畫完 */
  const pendingRef = useRef<Segment[]>([]);
  const rafRef = useRef<number | null>(null);
  const doneRef = useRef(false);
  const peekedRef = useRef(false);
  const sceneRef = useRef(0);
  const picRef = useRef(0);
  const lastFleckRef = useRef(0);
  const plinkRef = useRef(0);
  const revealStartRef = useRef(0);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const animalRef = useRef<HTMLSpanElement>(null);
  const swayRef = useRef<Animation | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);

  // 一開始固定第一隻，避免伺服器與瀏覽器亂數不同；之後才隨機
  const [pic, setPic] = useState(0);
  const [scene, setScene] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  /** 照現在的大小畫一層某個場景的遮蓋物，並重設「擦了多少」 */
  const paint = (sceneIdx: number) => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w < 10 || h < 10) return;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintCover(ctx, WIPE_SCENES[sceneIdx].cover, w, h);
    ctxRef.current = ctx;
    sizeRef.current = { w, h };
    gridRef.current = createGrid(w, h, CELL);
    pointersRef.current.clear();
    pendingRef.current = [];
    peekedRef.current = false;
  };

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const timers = timersRef;
    const reveal = revealTimerRef;
    const raf = rafRef;
    if (!wrapper) return;
    // 畫面大小改變（轉向）時重新蓋一層
    const ro = new ResizeObserver(() => {
      const { w, h } = sizeRef.current;
      if (doneRef.current || (w === wrapper.clientWidth && h === wrapper.clientHeight)) return;
      paint(sceneRef.current);
    });
    ro.observe(wrapper);
    return () => {
      ro.disconnect();
      timers.current.forEach(clearTimeout);
      if (reveal.current) clearTimeout(reveal.current);
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, []);

  /** 換下一張：先讓遮蓋物淡入蓋住，再換底下的圖，小朋友不會先看到答案 */
  const nextRound = () => {
    revealTimerRef.current = null;
    swayRef.current?.cancel();
    swayRef.current = null;
    const next = nextScene(sceneRef.current);
    paint(next);
    doneRef.current = false;
    setDone(false);
    timersRef.current.push(
      setTimeout(() => {
        sceneRef.current = next;
        picRef.current = pickHider([picRef.current]);
        setScene(next);
        setPic(picRef.current);
      }, FOG_FADE_MS)
    );
  };

  /** 動物出來玩的時間：每摸一下延長，但不超過上限 */
  const extendReveal = (now: number) => {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    const left = Math.min(REVEAL_MS, revealStartRef.current + REVEAL_MAX_MS - now);
    revealTimerRef.current = setTimeout(nextRound, Math.max(600, left));
  };

  const hop = () => animalRef.current?.animate(HOP, { duration: 420, easing: "ease-out", composite: "add" });

  const celebrate = (now: number) => {
    doneRef.current = true;
    pointersRef.current.clear();
    pendingRef.current = [];
    setDone(true);
    audioManager.success();
    const r = wrapperRef.current?.getBoundingClientRect();
    if (r) engineRef.current?.confetti(r.left + r.width / 2, r.top + r.height * 0.3, 36);
    timersRef.current.push(setTimeout(() => callHider(HIDERS[picRef.current]), 350));
    swayRef.current =
      animalRef.current?.animate(SWAY, {
        duration: 900,
        iterations: Infinity,
        direction: "alternate",
        easing: "ease-in-out",
      }) ?? null;
    revealStartRef.current = now;
    extendReveal(now);
  };

  /** 把這一格累積的擦拭線段一次畫完、算進度、出聲音和碎屑 */
  const flush = (now: number) => {
    rafRef.current = null;
    const ctx = ctxRef.current;
    const grid = gridRef.current;
    const segs = pendingRef.current;
    pendingRef.current = [];
    if (!ctx || !grid || doneRef.current || segs.length === 0) return;

    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = BRUSH * 2;
    ctx.beginPath();
    let added = 0;
    for (const s of segs) {
      ctx.moveTo(s.x0, s.y0);
      ctx.lineTo(s.x1 + 0.01, s.y1);
      added += wipeLine(grid, s.x0, s.y0, s.x1, s.y1, BRUSH);
    }
    ctx.stroke();
    if (added === 0) return;

    const cover = WIPE_SCENES[sceneRef.current].cover;
    COVER_SOUND[cover]();
    if (now - lastFleckRef.current > FLECK_GAP_MS) {
      lastFleckRef.current = now;
      const last = segs[segs.length - 1];
      const r = canvasRef.current?.getBoundingClientRect();
      const colors = COVER_FLECKS[cover];
      if (r)
        engineRef.current?.burst(
          r.left + last.x1,
          r.top + last.y1,
          colors[Math.floor(Math.random() * colors.length)],
          4
        );
    }

    // 臉先被擦開：動物探頭叫一聲（還沒全部擦完就有回饋）
    const { w, h } = sizeRef.current;
    if (!peekedRef.current && regionRatio(grid, ...faceBox(w, h, 0.36)) >= PEEK_RATIO) {
      peekedRef.current = true;
      hop();
      callHider(HIDERS[picRef.current]);
    }
    if (clearedRatio(grid) >= DONE_RATIO) celebrate(now);
  };

  const queue = (id: number, x: number, y: number) => {
    if (doneRef.current) return;
    const last = pointersRef.current.get(id) ?? { x, y };
    pointersRef.current.set(id, { x, y });
    pendingRef.current.push({ x0: last.x, y0: last.y, x1: x, y1: y });
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(flush);
  };

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** 擦乾淨之後：摸動物會跳一下、叫一聲 */
  const tapAnimal = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!doneRef.current) return;
    hop();
    callHider(HIDERS[picRef.current]);
    engineRef.current?.sparkle(e.clientX, e.clientY, 10);
    extendReveal(e.timeStamp);
  };

  /** 擦乾淨之後：摸角落的裝飾會轉一圈 */
  const tapDeco = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.stopPropagation();
    e.currentTarget.animate(SPIN, { duration: 500, easing: "ease-out" });
    babySfx.boing();
    engineRef.current?.sparkle(e.clientX, e.clientY, 6);
    if (doneRef.current) extendReveal(e.timeStamp);
  };

  /** 窗戶外面亂拍：叮一聲、冒小星星 */
  const tapOutside = (e: React.PointerEvent) => {
    babySfx.plink(plinkRef.current++);
    engineRef.current?.sparkle(e.clientX, e.clientY, 6);
  };

  const animal = HIDERS[pic];
  const sc = WIPE_SCENES[scene];
  const decoPos = ["top-[8%] left-[10%]", "bottom-[10%] left-[12%]", "bottom-[14%] right-[10%]"];

  return (
    <div
      className="fixed inset-0 flex flex-col bg-[#ECEFF1] select-none overflow-hidden"
      style={{ touchAction: "none" }}
      onPointerDown={tapOutside}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ParticleCanvas engineRef={engineRef} />
      <h1 className="pt-6 pb-3 landscape:pt-2 landscape:pb-1 pl-20 pr-6 text-3xl landscape:text-2xl font-black text-[#29B6F6] text-center animate-bounce-in">
        🫧 擦窗戶
      </h1>

      <div
        ref={wrapperRef}
        className="relative flex-1 mx-3 mb-3 landscape:ml-20 landscape:mr-6 landscape:mb-2 rounded-3xl overflow-hidden shadow-inner border-8 border-white"
        style={{ containerType: "size" }}
      >
        {/* 遮蓋物底下的圖 */}
        <div className="absolute inset-0 flex items-center justify-center" style={{ background: sc.bg }}>
          {sc.deco.map((d, i) => (
            <span
              key={`${sc.id}-${i}`}
              className={`absolute ${decoPos[i]} leading-none`}
              style={{ fontSize: "min(13cqw, 13cqh)" }}
              onPointerDown={tapDeco}
            >
              {d}
            </span>
          ))}
          <span
            ref={animalRef}
            className="relative leading-none [&>svg]:w-full [&>svg]:h-full"
            style={{ width: "min(58cqw, 58cqh)", height: "min(58cqw, 58cqh)" }}
            onPointerDown={tapAnimal}
          >
            <span
              key={`${pic}-${done}`}
              className={`absolute inset-0 [&>svg]:w-full [&>svg]:h-full ${done ? "animate-bounce-in" : ""}`}
            >
              <HiderArt hider={animal} size={190} />
            </span>
          </span>
          {done && (
            <span className="absolute top-[8%] px-5 py-1 rounded-full bg-white/90 text-3xl font-black text-[#FF7043] shadow animate-bounce-in pointer-events-none">
              {animal.label}！🎉
            </span>
          )}
        </div>

        {/* 遮蓋物 */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{
            opacity: done ? 0 : 1,
            transition: `opacity ${FOG_FADE_MS}ms ease`,
            pointerEvents: done ? "none" : "auto",
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const p = pos(e);
            queue(e.pointerId, p.x, p.y);
          }}
          onPointerMove={(e) => {
            if (!pointersRef.current.has(e.pointerId)) return;
            const p = pos(e);
            queue(e.pointerId, p.x, p.y);
          }}
          onPointerUp={(e) => pointersRef.current.delete(e.pointerId)}
          onPointerCancel={(e) => pointersRef.current.delete(e.pointerId)}
        />
      </div>
    </div>
  );
}
