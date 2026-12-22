"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { ToyButton } from "@/components/ui/kit";
import { WORLD, type SpotKind } from "@/lib/city/map";
import { findCar, type GameState } from "@/lib/city/sim";
import { SPOT_ART } from "./CityMenu";
import { TopSheet } from "./RetroMenu";
import { SPOT_LOOK, drawBigMap, type Guide } from "./cityMapRender";

/** 點在地點附近就算點到它（佔地圖寬的比例） */
const SNAP = 0.07;
const KINDS: readonly SpotKind[] = ["delivery", "race", "garage"];

interface CityMapProps {
  game: GameState;
  img: HTMLCanvasElement;
  guide: Guide | null;
  onPick: (g: Guide | null) => void;
  onClose: () => void;
}

/** 整座城市的地圖（遊戲暫停中）：點地圖或下面的按鈕，箭頭就會帶路 */
export default function CityMap({ game, img, guide, onPick, onClose }: CityMapProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const size = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (size === 0 || c.width === size) return;
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      if (ctx) drawBigMap(ctx, game, img, size, guide);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [game, img, guide]);

  const me = findCar(game, game.player.car) ?? game.player;
  const nearest = (kind: SpotKind) =>
    game.map.spots
      .filter((s) => s.kind === kind)
      .reduce((a, b) => (Math.hypot(b.x - me.x, b.y - me.y) < Math.hypot(a.x - me.x, a.y - me.y) ? b : a));

  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * WORLD;
    const y = ((e.clientY - r.top) / r.height) * WORLD;
    const near = game.map.spots.find((s) => Math.hypot(s.x - x, s.y - y) < SNAP * WORLD);
    onPick(near ? { x: near.x, y: near.y, spot: near.kind, picked: true } : { x, y, picked: true });
  };

  return (
    <TopSheet title="城市地圖" wide onClose={onClose}>
      <div className="city-map">
        <canvas ref={ref} onPointerUp={tap} className="city-map-canvas" aria-label="整座城市的地圖，點一下設定要去的地方" />
        <div className="flex flex-col gap-2.5">
          <p className="text-base font-bold leading-snug text-white/85">{game.mission ? "工作中，先送到圖釘的地方" : "點地圖上想去的地方，箭頭會帶路"}</p>
          {!game.mission &&
            KINDS.map((kind) => (
              <ToyButton
                key={kind}
                tone="night"
                onClick={() => {
                  const s = nearest(kind);
                  onPick({ x: s.x, y: s.y, spot: kind, picked: true });
                }}
                className="!justify-start"
              >
                {SPOT_ART[kind]}
                {SPOT_LOOK[kind].name}
              </ToyButton>
            ))}
          {guide?.picked && !game.mission && (
            <ToyButton tone="white" icon="close" onClick={() => onPick(null)}>
              不用帶路了
            </ToyButton>
          )}
        </div>
      </div>
    </TopSheet>
  );
}
