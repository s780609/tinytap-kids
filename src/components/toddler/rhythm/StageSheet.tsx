"use client";

import { useEffect, useRef, useState } from "react";
import ArtCanvas from "@/components/toddler/ArtCanvas";
import { Icon, Star } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/kit";
import { audioManager } from "@/lib/audio/AudioManager";
import { LANE_COUNT } from "@/lib/rhythm/chart";
import { computeLayout } from "@/lib/rhythm/playfield";
import { UNLOCKS, isUnlocked, unlockedList, type Unlock } from "@/lib/rhythm/progress";
import { buzz } from "@/lib/utils/haptics";
import { guestDrawer } from "./band";
import { drawBand, drawParticles, drawStageBase, type StaticCache } from "./drawPlay";
import { jump, nearestMember, newFx, popNote, updateFx, type Fx, type Geometry } from "./fx";
import { LANE_COLORS, paintStage } from "./stageRender";
import { saveScene } from "./stores";

const SCENES = UNLOCKS.filter((u) => u.kind === "scene");
const GUESTS = UNLOCKS.filter((u) => u.kind === "guest");

/** 只要舞台那一截：畫面高度設成跟舞台一樣高 */
function stageGeometry(w: number, h: number, dpr: number): Geometry {
  const layout = computeLayout(w, 700, LANE_COUNT);
  const floorY = h - 18;
  const animalSize = Math.min(layout.laneW * 0.72, h * 0.52);
  return {
    ...layout,
    stage: { x: 0, y: 0, w, h },
    fieldTop: h,
    floorY,
    animalSize,
    animalY: floorY + 6 - animalSize / 2,
    w,
    h,
    dpr,
  };
}

/** 佈景的小縮圖 */
function SceneThumb({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    c.width = 220;
    c.height = 132;
    ctx.setTransform(220 / 360, 0, 0, 220 / 360, 0, 0);
    paintStage(ctx, id, stageGeometry(360, 216, 1));
  }, [id]);
  return <canvas ref={ref} className="block w-full aspect-[5/3] rounded-xl" aria-hidden />;
}

/** 可以點著玩的小舞台：點樂手會跳起來、玩一下自己的樂器 */
function StagePreview({ scene, guests, fxRef, onPoke }: {
  scene: string;
  guests: string[];
  fxRef: React.RefObject<Fx>;
  onPoke: (lane: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lookRef = useRef({ scene, guests });
  const geomRef = useRef<Geometry | null>(null);
  useEffect(() => {
    lookRef.current = { scene, guests };
  }, [scene, guests]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const cache: StaticCache = { key: "", stage: null, field: null };
    const measure = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w < 40 || h < 40) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      geomRef.current = stageGeometry(w, h, dpr);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const ctx = canvas.getContext("2d");
      const g = geomRef.current;
      const fx = fxRef.current;
      updateFx(fx, dt);
      if (ctx && g) {
        drawStageBase(ctx, g, cache, lookRef.current.scene, fx, fx.time * 2);
        drawBand(ctx, g, fx, lookRef.current.guests, "idle", 0);
        drawParticles(ctx, fx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [fxRef]);

  return (
    <canvas
      ref={ref}
      className="block h-full w-full rounded-2xl touch-none"
      onPointerDown={(e) => {
        const g = geomRef.current;
        if (!g) return;
        const lane = nearestMember(g, e.clientX - e.currentTarget.getBoundingClientRect().left);
        const fx = fxRef.current;
        jump(fx.members[lane], 26);
        fx.members[lane].punch = 1;
        fx.guests.forEach((a) => jump(a, 10));
        popNote(fx, g, lane, LANE_COLORS[lane]);
        buzz();
        onPoke(lane);
      }}
    />
  );
}

export default function StageSheet({ stars, scene, onPoke, onClose }: {
  stars: number;
  scene: string;
  /** 發出那位樂手的樂器聲 */
  onPoke: (lane: number) => void;
  onClose: () => void;
}) {
  const fxRef = useRef<Fx>(newFx());
  const [note, setNote] = useState("點點看台上的樂手！");
  const guests = unlockedList(stars, "guest").map((u) => u.id);

  const tap = (u: Unlock) => {
    audioManager.pop();
    if (!isUnlocked(u.id, stars)) {
      const more = u.stars - stars;
      setNote(u.kind === "scene" ? `再收集 ${more} 顆星星，就能換上「${u.name}」` : `再收集 ${more} 顆星星，${u.name}就會來幫忙`);
      return;
    }
    buzz();
    if (u.kind === "scene") {
      saveScene(u.id);
      setNote(`舞台換成「${u.name}」了`);
    } else {
      const guest = fxRef.current.guests[guests.indexOf(u.id)];
      if (guest) jump(guest, 34);
      audioManager.speak(u.name);
      setNote(`${u.name}在後面幫忙跳舞`);
    }
  };

  const lockTag = (u: Unlock) => (
    <span className="absolute inset-0 flex items-center justify-center">
      <span className="flex items-center gap-1 rounded-full bg-ink/80 px-2 py-1 text-sm font-black text-white">
        <Icon name="lock" size={14} />
        {u.stars}
        <Star size={14} />
      </span>
    </span>
  );

  return (
    <Sheet title="佈置舞台" wide onClose={onClose}>
      <div className="grid gap-4 landscape:grid-cols-2">
        <div>
          <div className="h-[max(136px,21dvh)] landscape:h-[min(48dvh,260px)]">
            <StagePreview scene={scene} guests={guests} fxRef={fxRef} onPoke={onPoke} />
          </div>
          <p className="mt-2 min-h-6 text-center text-base font-bold" aria-live="polite">
            {note}
          </p>
        </div>
        <div>
          <h3 className="text-base font-black">佈景</h3>
          <div className="mt-1 grid grid-cols-3 gap-2 landscape:max-lg:grid-cols-5 landscape:max-lg:gap-1.5">
            {SCENES.map((u) => {
              const open = isUnlocked(u.id, stars);
              const on = u.id === scene;
              return (
                <button
                  key={u.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={open ? u.name : `${u.name}（要 ${u.stars} 顆星星）`}
                  onClick={() => tap(u)}
                  className={`rounded-2xl p-1 text-xs font-black transition-transform active:scale-95 ${
                    on ? "bg-[#3D8BFD] text-white" : "bg-ink/8"
                  }`}
                >
                  <span className="relative block">
                    <span className={open ? "" : "block opacity-45 grayscale"}>
                      <SceneThumb id={u.id} />
                    </span>
                    {!open && lockTag(u)}
                  </span>
                  <span className="block py-1 leading-tight">{u.name}</span>
                </button>
              );
            })}
          </div>
          <h3 className="mt-3 text-base font-black">來幫忙的朋友</h3>
          <div className="mt-1 grid grid-cols-4 gap-2">
            {GUESTS.map((u) => {
              const open = isUnlocked(u.id, stars);
              return (
                <button
                  key={u.id}
                  type="button"
                  aria-label={open ? u.name : `${u.name}（要 ${u.stars} 顆星星）`}
                  onClick={() => tap(u)}
                  className="flex flex-col items-center rounded-2xl bg-ink/8 p-1.5 text-xs font-black transition-transform active:scale-95"
                >
                  <span className="relative">
                    <ArtCanvas draw={guestDrawer(u.id)} size={56} className={open ? "" : "brightness-0 opacity-20"} />
                    {!open && lockTag(u)}
                  </span>
                  <span className="py-0.5">{open ? u.name : "還沒來"}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
