"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icons";
import { ToyButton, ResultCard } from "@/components/ui/kit";
import { BONUS_EVERY, DIFFICULTIES, ITEM_KINDS } from "@/lib/pacman/levels";
import type { Difficulty, FruitKind } from "@/lib/pacman/levels";
import { COLS, ROWS, mazeForLevel } from "@/lib/pacman/maze";
import { createGame } from "@/lib/pacman/sim";
import { parseHiScores, parseProgress, type DiffMap } from "@/lib/tank/score";
import RetroMenu, { Fact, PixelCanvas, StageGrid } from "./RetroMenu";
import { EndActions, ScoreLine } from "./RetroOverlays";
import { DpadArt, KeysArt, SwipeArt } from "./controlArt";
import { createRenderCache, drawFruit, drawGame, drawGhostIcon, drawItemIcon, drawPacIcon } from "./pacmanRender";
import { makeStore } from "./store";

const HI_FALLBACK: DiffMap = { classic: 0, easy: 0 };
const PROGRESS_FALLBACK: DiffMap = { classic: 1, easy: 1 };
export const hiStore = makeStore("tinytap-pacman-hi", parseHiScores, HI_FALLBACK);
/** 最遠到第幾關 */
export const progressStore = makeStore("tinytap-pacman-progress", parseProgress, PROGRESS_FALLBACK);

const DIFFS = [
  { value: "classic", label: "經典", desc: "3 條命，越後面鬼越快" },
  { value: "easy", label: "輕鬆", desc: "5 條命，鬼比較慢、變藍比較久" },
] as const satisfies readonly { value: Difficulty; label: string; desc: string }[];

/** 格子上最少排幾關（後面鎖著的讓人知道還有路要走） */
const MIN_CELLS = 8;

function MazeMap({ level }: { level: number }) {
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number) => {
      const s = createGame(DIFFICULTIES.classic, 1, level);
      s.phase = "playing";
      drawGame(ctx, w / COLS, s, createRenderCache());
    },
    [level]
  );
  return <PixelCanvas width={COLS * 12} height={ROWS * 12} draw={draw} smooth />;
}

const pac = (ctx: CanvasRenderingContext2D, w: number) => drawPacIcon(ctx, w);
const ghost = (ctx: CanvasRenderingContext2D, w: number) => drawGhostIcon(ctx, w, false);
const blue = (ctx: CanvasRenderingContext2D, w: number) => drawGhostIcon(ctx, w, true);
const items = ITEM_KINDS.map((kind) => (ctx: CanvasRenderingContext2D, w: number) => drawItemIcon(ctx, kind, w / 2, w / 2, w * 0.42));
const star = (ctx: CanvasRenderingContext2D, w: number) => {
  ctx.fillStyle = "#FFE45C";
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? w * 0.48 : w * 0.2;
    ctx.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r);
  }
  ctx.fill();
};

export function PacIcon({ size }: { size: number }) {
  return (
    <span style={{ width: size, height: size }} className="shrink-0">
      <PixelCanvas width={48} height={48} draw={pac} smooth className="h-full w-full" />
    </span>
  );
}
/** 這一關會出現的水果 */
export function FruitIcon({ kind }: { kind: FruitKind }) {
  const draw = useCallback((ctx: CanvasRenderingContext2D, w: number) => drawFruit(ctx, kind, w / 2, w / 2, w * 0.45), [kind]);
  return (
    <span className="h-5 w-5 shrink-0">
      <PixelCanvas width={48} height={48} draw={draw} smooth className="h-full w-full" />
    </span>
  );
}

const Art = ({ draw, size = 40 }: { draw: (ctx: CanvasRenderingContext2D, w: number) => void; size?: number }) => (
  <span style={{ width: size, height: size }}>
    <PixelCanvas width={80} height={80} draw={draw} smooth className="h-full w-full" />
  </span>
);

const HELP = [
  { art: SwipeArt, text: "在畫面上滑一下就轉彎，手指不用離開" },
  { art: DpadArt, text: "也可以按十字鍵" },
  { art: <Art draw={pac} />, text: "先滑好方向，黃色箭頭會告訴你在哪個路口轉" },
  { art: <Art draw={ghost} />, text: "吃光豆子就過關，不要被鬼碰到" },
  { art: <Art draw={blue} />, text: "吃大顆的豆子，鬼會變藍，這時候換你吃鬼" },
  {
    art: (
      <span className="flex gap-0.5">
        {items.map((d, i) => (
          <Art key={i} draw={d} size={18} />
        ))}
      </span>
    ),
    text: "道具：跑更快、鬼結冰、吸豆子",
  },
  { art: <Art draw={star} />, text: `每過 ${BONUS_EVERY} 關有獎勵關，沒有鬼，盡量收集星星` },
  { art: KeysArt, text: "電腦：也可以用方向鍵，P 暫停" },
];

interface PacmanMenuProps {
  difficulty: Difficulty;
  onDifficulty: (d: Difficulty) => void;
  /** 還沒選過就從第 1 關 */
  picked: number;
  onPick: (n: number) => void;
  onStart: (n: number) => void;
}

export default function PacmanMenu({ difficulty, onDifficulty, picked, onPick, onStart }: PacmanMenuProps) {
  const hi = useSyncExternalStore(hiStore.subscribe, hiStore.get, hiStore.server);
  const best = useSyncExternalStore(progressStore.subscribe, progressStore.get, progressStore.server);
  const unlocked = best[difficulty];
  const chosen = Math.min(picked, unlocked);
  // 關卡沒有盡頭：一直多排幾格鎖著的在後面
  const count = Math.max(MIN_CELLS, unlocked + 4);

  return (
    <RetroMenu
      title="小精靈"
      hint="吃光豆子，別被鬼抓到"
      screen={<MazeMap key={chosen} level={chosen} />}
      headline={`第 ${chosen} 關　${mazeForLevel(chosen).def.name}`}
      facts={
        <>
          <Fact icon={<Icon name="trophy" size={20} />} label="最高分" value={hi[difficulty].toLocaleString()} />
          <Fact icon={<Icon name="next" size={20} />} label="最遠" value={`第 ${unlocked} 關`} />
        </>
      }
      difficulty={{ value: difficulty, onChange: onDifficulty, options: DIFFS }}
      startLabel={chosen === 1 ? "開始" : `開始第 ${chosen} 關`}
      startTone="yellow"
      onStart={() => onStart(chosen)}
      help={HELP}
    >
      <StageGrid
        title="從哪一關開始"
        cells={Array.from({ length: count }, (_, i) => ({
          n: i + 1,
          name: mazeForLevel(i + 1).def.name,
          thumb: <MazeMap level={i + 1} />,
        }))}
        unlocked={unlocked}
        chosen={chosen}
        onPick={onPick}
        onStart={onStart}
      />
    </RetroMenu>
  );
}

export interface EndInfo {
  diff: Difficulty;
  level: number;
  score: number;
  newRecord: boolean;
  newLevelRecord: boolean;
}

export function PacmanOver({ info, onStart, onMenu }: { info: EndInfo; onStart: (level: number) => void; onMenu: () => void }) {
  const label = DIFFS.find((o) => o.value === info.diff)!.label;
  return (
    <ResultCard
      title="遊戲結束"
      message={`${label}　到第 ${info.level} 關${info.newLevelRecord ? "，走得最遠的一次！" : ""}`}
      dark
      actions={
        info.level > 1 ? (
          <EndActions
            main={{ label: `從第 ${info.level} 關接著玩`, note: "分數從 0 算", icon: "restart", onClick: () => onStart(info.level) }}
            others={[
              { label: "從第 1 關", onClick: () => onStart(1) },
              { label: "回選單", icon: "menu", onClick: onMenu },
            ]}
          />
        ) : (
          <>
            <ToyButton tone="yellow" size="lg" icon="restart" onClick={() => onStart(1)}>
              再玩一次
            </ToyButton>
            <ToyButton tone="night" size="lg" icon="menu" onClick={onMenu}>
              回選單
            </ToyButton>
          </>
        )
      }
    >
      <ScoreLine score={info.score} best={hiStore.get()[info.diff]} isNew={info.newRecord} />
    </ResultCard>
  );
}
