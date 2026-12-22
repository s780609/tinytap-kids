"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import { HIDERS, pickHider } from "@/lib/peekaboo/peekaboo";
import {
  DONE_RATIO,
  brushRadius,
  clearedRatio,
  createGrid,
  regionRatio,
  wipeLine,
  type WipeGrid,
} from "@/lib/wipe/wipeGrid";
import { COVER_FLECKS, PEEK_RATIO, WIPE_SCENES, faceBox, nextScene } from "@/lib/wipe/wipeScenes";
import { buzz } from "@/lib/utils/haptics";
import BabyBar from "./BabyBar";
import { HiderArt, callHider } from "./HiderArt";
import ParticleCanvas from "./ParticleCanvas";
import { COVER_SOUND, paintCover } from "./wipeCovers";
import { babySfx } from "./babySfx";

const CELL = 24;
/** 剩下一點點時，刮刀從上往下刮乾淨要多久 */
const SWEEP_MS = 750;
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
/** 擦乾淨後每摸動物一下換一個動作：跳、轉圈圈、變大給你看 */
const TRICKS: Keyframe[][] = [
  HOP,
  [{ transform: "rotate(0)" }, { transform: "rotate(-15deg) scale(1.05)", offset: 0.15 }, { transform: "rotate(360deg)" }],
  [
    { transform: "scale(1)" },
    { transform: "scale(1.35, 1.25)", offset: 0.35 },
    { transform: "scale(1.2, 1.35)", offset: 0.6 },
    { transform: "scale(1)" },
  ],
];
const SPIN: Keyframe[] = [
  { transform: "scale(1) rotate(0)" },
  { transform: "scale(1.35) rotate(-20deg)", offset: 0.4 },
  { transform: "scale(1) rotate(0)" },
];

/** 有笑臉的海綿 */
function Sponge({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x={6} y={24} width={88} height={60} rx={16} fill="#DB9E10" />
      <rect x={6} y={18} width={88} height={58} rx={16} fill="#FFCA3A" />
      <g fill="#EDB21F">
        <circle cx={20} cy={32} r={5} />
        <circle cx={78} cy={30} r={6} />
        <circle cx={84} cy={60} r={4} />
        <circle cx={17} cy={62} r={4} />
        <circle cx={50} cy={27} r={3.4} />
      </g>
      <circle cx={37} cy={44} r={5} fill="#24305E" />
      <circle cx={63} cy={44} r={5} fill="#24305E" />
      <path d="M41 54Q50 63 59 54" fill="none" stroke="#24305E" strokeWidth={4} strokeLinecap="round" />
      <g fill="#fff">
        <circle cx={14} cy={78} r={8} />
        <circle cx={28} cy={84} r={10} />
        <circle cx={45} cy={82} r={8} />
        <circle cx={60} cy={86} r={9} />
        <circle cx={76} cy={83} r={10} />
        <circle cx={90} cy={76} r={6} />
      </g>
    </svg>
  );
}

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
  const sizeRef = useRef({ w: 0, h: 0, brush: 46 });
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
  const sweepRef = useRef<number | null>(null);
  const trickRef = useRef(0);
  const animalRef = useRef<HTMLSpanElement>(null);
  /** 動物走去哪裡（擦乾淨後點哪裡牠就跳過去） */
  const moverRef = useRef<HTMLSpanElement>(null);
  const spongeRef = useRef<HTMLDivElement>(null);
  const squeegeeRef = useRef<HTMLDivElement>(null);
  const swayRef = useRef<Animation | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);

  // 一開始固定第一隻，避免伺服器與瀏覽器亂數不同；之後才隨機
  const [pic, setPic] = useState(0);
  const [scene, setScene] = useState(0);
  const [done, setDone] = useState(false);
  /** 這一張開始擦了沒；還沒擦之前海綿在中間自己晃，告訴寶寶可以擦 */
  const [touched, setTouched] = useState(false);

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
    sizeRef.current = { w, h, brush: brushRadius(w, h) };
    gridRef.current = createGrid(w, h, CELL);
    pointersRef.current.clear();
    pendingRef.current = [];
    peekedRef.current = false;
    moveSponge(w / 2, h / 2);
    setTouched(false);
  };

  /** 海綿跟著手指走，看得出來一次擦多寬 */
  const moveSponge = (x: number, y: number) => {
    const el = spongeRef.current;
    if (!el) return;
    const size = sizeRef.current.brush * 2;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
  };

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const timers = timersRef;
    const reveal = revealTimerRef;
    const raf = rafRef;
    const sweep = sweepRef;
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
      if (sweep.current !== null) cancelAnimationFrame(sweep.current);
    };
    // paint 只用到 ref 與 setState，掛載時裝一次就好
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        if (moverRef.current) moverRef.current.style.transform = "";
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

  /** 只剩一點點：一把刮刀從上面刮到下面，把剩下的帶走，再慶祝 */
  const sweepAway = (start: number) => {
    doneRef.current = true;
    pointersRef.current.clear();
    pendingRef.current = [];
    audioManager.whoosh();
    const { w, h } = sizeRef.current;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / SWEEP_MS);
      // 慢慢起步、慢慢停
      const y = (t * t * (3 - 2 * t)) * (h + 60);
      const ctx = ctxRef.current;
      if (ctx) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillRect(0, 0, w, y);
      }
      if (squeegeeRef.current) squeegeeRef.current.style.transform = `translateY(${y - 60}px)`;
      if (t < 1) {
        sweepRef.current = requestAnimationFrame(step);
        return;
      }
      sweepRef.current = null;
      if (squeegeeRef.current) squeegeeRef.current.style.transform = "translateY(-120px)";
      celebrate(now);
    };
    sweepRef.current = requestAnimationFrame(step);
  };

  const celebrate = (now: number) => {
    setDone(true);
    audioManager.success();
    buzz("success");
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
    const { w, h, brush } = sizeRef.current;
    ctx.lineWidth = brush * 2;
    ctx.beginPath();
    let added = 0;
    for (const s of segs) {
      ctx.moveTo(s.x0, s.y0);
      ctx.lineTo(s.x1 + 0.01, s.y1);
      added += wipeLine(grid, s.x0, s.y0, s.x1, s.y1, brush);
    }
    ctx.stroke();
    const tip = segs[segs.length - 1];
    moveSponge(tip.x1, tip.y1);
    if (added === 0) return;

    const cover = WIPE_SCENES[sceneRef.current].cover;
    COVER_SOUND[cover]();
    if (now - lastFleckRef.current > FLECK_GAP_MS) {
      lastFleckRef.current = now;
      const r = canvasRef.current?.getBoundingClientRect();
      const colors = COVER_FLECKS[cover];
      if (r)
        engineRef.current?.burst(
          r.left + tip.x1,
          r.top + tip.y1,
          colors[Math.floor(Math.random() * colors.length)],
          4
        );
    }

    // 臉先被擦開：動物探頭叫一聲（還沒全部擦完就有回饋）
    if (!peekedRef.current && regionRatio(grid, ...faceBox(w, h, 0.36)) >= PEEK_RATIO) {
      peekedRef.current = true;
      hop();
      callHider(HIDERS[picRef.current]);
    }
    if (clearedRatio(grid) >= DONE_RATIO) sweepAway(now);
  };

  const queue = (id: number, x: number, y: number) => {
    if (doneRef.current) return;
    const last = pointersRef.current.get(id) ?? { x, y };
    pointersRef.current.set(id, { x, y });
    if (!touched) setTouched(true);
    pendingRef.current.push({ x0: last.x, y0: last.y, x1: x, y1: y });
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(flush);
  };

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** 擦乾淨之後：摸動物會叫一聲，跳一跳、轉圈圈、變大，每次不一樣 */
  const tapAnimal = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!doneRef.current) return;
    animalRef.current?.animate(TRICKS[++trickRef.current % TRICKS.length], {
      duration: 520,
      easing: "ease-out",
      composite: "add",
    });
    babySfx.boing();
    callHider(HIDERS[picRef.current]);
    engineRef.current?.sparkle(e.clientX, e.clientY, 10);
    extendReveal(e.timeStamp);
  };

  /** 擦乾淨之後：點風景的哪裡，動物就跳過去 */
  const tapScene = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!done) return;
    const r = wrapperRef.current?.getBoundingClientRect();
    const mover = moverRef.current;
    if (!r || !mover) return;
    // 留一點邊，整隻都看得到
    const roomX = Math.max(0, r.width / 2 - mover.offsetWidth * 0.5);
    const roomY = Math.max(0, r.height / 2 - mover.offsetHeight * 0.5);
    const dx = Math.max(-roomX, Math.min(roomX, e.clientX - r.left - r.width / 2));
    const dy = Math.max(-roomY, Math.min(roomY, e.clientY - r.top - r.height / 2));
    mover.style.transform = `translate(${dx}px, ${dy}px)`;
    hop();
    babySfx.boing();
    engineRef.current?.sparkle(e.clientX, e.clientY, 6);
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
  const decoPos = ["top-[5%] left-[5%]", "bottom-[10%] left-[12%]", "bottom-[14%] right-[10%]"];

  return (
    <div
      className="baby-layout select-none wipe-wall"
      onPointerDown={tapOutside}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ParticleCanvas engineRef={engineRef} />
      <BabyBar title="擦窗戶" />

      <div className="wipe-frame">
        <div ref={wrapperRef} className="relative w-full h-full rounded-[18px] overflow-hidden" style={{ containerType: "size" }}>
          {/* 遮蓋物底下的圖 */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ background: sc.bg }}
            onPointerDown={tapScene}
          >
            {sc.deco.map((d, i) => (
              <span
                key={`${sc.id}-${i}`}
                className={`absolute ${decoPos[i]} leading-none`}
                style={{ fontSize: "min(17cqw, 17cqh)" }}
                onPointerDown={tapDeco}
              >
                {d}
              </span>
            ))}
            <span
              ref={moverRef}
              className="relative transition-transform duration-500 ease-out"
              style={{ width: "min(66cqw, 66cqh)", height: "min(66cqw, 66cqh)" }}
              onPointerDown={tapAnimal}
            >
              <span ref={animalRef} className="absolute inset-0">
                <span
                  key={`${pic}-${done}`}
                  className={`absolute inset-0 [&>svg]:w-full [&>svg]:h-full ${done ? "animate-bounce-in" : ""}`}
                >
                  <HiderArt hider={animal} size={190} />
                </span>
              </span>
            </span>
            {done && (
              <span className="absolute top-[4%] px-6 py-1 rounded-full bg-white text-3xl font-black text-ink shadow-lg animate-bounce-in pointer-events-none">
                {animal.label}！
              </span>
            )}
          </div>

          {/* 遮蓋物 */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full"
            style={{
              opacity: done ? 0 : 1,
              // 已經刮乾淨了，直接拿掉；下一張才慢慢起霧蓋上來
              transition: done ? "none" : `opacity ${FOG_FADE_MS}ms ease`,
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

          <div
            ref={spongeRef}
            className="absolute left-0 top-0 pointer-events-none transition-opacity duration-300"
            style={{ opacity: done ? 0 : 1 }}
          >
            <Sponge className={`w-full h-full ${touched ? "" : "wipe-nudge"}`} />
          </div>
          <div ref={squeegeeRef} className="wipe-squeegee" aria-hidden />
        </div>
      </div>
    </div>
  );
}
