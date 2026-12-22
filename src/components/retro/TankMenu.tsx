"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Icon, Star } from "@/components/ui/icons";
import type { Difficulty, EnemyKind, PowerKind } from "@/lib/tank/constants";
import { DIFFICULTIES } from "@/lib/tank/difficulty";
import { HI_KEY, PROGRESS_KEY, STARS_KEY, parseHiScores, parseProgress, parseStageStars, totalStars } from "@/lib/tank/score";
import type { DiffMap, StarMap } from "@/lib/tank/score";
import { createStage } from "@/lib/tank/sim";
import { STAGES, isBossStage } from "@/lib/tank/stages";
import RetroMenu, { Fact, PixelCanvas, StageGrid } from "./RetroMenu";
import { ButtonArt, DpadArt, KeysArt } from "./controlArt";
import { makeStore } from "./store";
import { createRenderCache, drawGame, drawPowerIcon, drawTankIcon } from "./tankRender";

const HI_FALLBACK: DiffMap = { classic: 0, easy: 0 };
const PROGRESS_FALLBACK: DiffMap = { classic: 1, easy: 1 };
const STARS_FALLBACK: StarMap = { classic: [], easy: [] };
export const hiStore = makeStore(HI_KEY, parseHiScores, HI_FALLBACK);
export const progressStore = makeStore(PROGRESS_KEY, parseProgress, PROGRESS_FALLBACK);
export const starsStore = makeStore(STARS_KEY, parseStageStars, STARS_FALLBACK);

const DIFFS = [
  { value: "classic", label: "經典", desc: "3 條命，每關 20 台敵車" },
  { value: "easy", label: "輕鬆", desc: "5 條命，每關 10 台、開得比較慢" },
] as const satisfies readonly { value: Difficulty; label: string; desc: string }[];

export const diffLabel = (d: Difficulty) => DIFFS.find((o) => o.value === d)!.label;

/** 小坦克圖示（資訊列、結算、說明） */
export function TankIcon({ kind, size }: { kind: "player" | EnemyKind; size: number }) {
  const draw = useCallback((ctx: CanvasRenderingContext2D, w: number) => drawTankIcon(ctx, w, kind), [kind]);
  return (
    <span style={{ width: size, height: size }} className="shrink-0">
      <PixelCanvas width={48} height={48} draw={draw} className="h-full w-full" />
    </span>
  );
}

function PowerIcon({ kind }: { kind: PowerKind }) {
  const draw = useCallback((ctx: CanvasRenderingContext2D, w: number) => drawPowerIcon(ctx, w, kind), [kind]);
  return <PixelCanvas width={32} height={32} draw={draw} className="h-6 w-6" />;
}

/** 這一關的地圖（真的用遊戲的畫法畫開場的樣子） */
function StageMap({ n }: { n: number }) {
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number) => {
      const s = createStage(DIFFICULTIES.classic, n - 1, { score: 0, lives: 3, stars: 0, nextLifeIdx: 0 }, 1);
      drawGame(ctx, w, s, createRenderCache());
    },
    [n]
  );
  return <PixelCanvas width={208} height={208} draw={draw} />;
}

const HELP = [
  { art: DpadArt, text: "按住十字鍵開車，手指滑動就換方向" },
  { art: ButtonArt, text: "發射按鈕按住不放會連發" },
  { art: <TankIcon kind="basic" size={40} />, text: "守住下面的老鷹，打光全部敵車就過關" },
  {
    art: (
      <span className="grid grid-cols-2 gap-0.5">
        <PowerIcon kind="star" />
        <PowerIcon kind="helmet" />
        <PowerIcon kind="clock" />
        <PowerIcon kind="shovel" />
      </span>
    ),
    text: "打中閃紅光的車會掉道具：子彈變強、護盾、敵人定住、基地變鋼牆",
  },
  { art: <TankIcon kind="boss" size={44} />, text: "每 5 關有大魔王，趁基地的鋼牆還在時打倒它" },
  {
    art: (
      <span className="flex">
        <Star size={20} />
        <Star size={20} />
      </span>
    ),
    text: "三顆星：過關、沒被打爆、在地圖上面的綠線縮完之前過關",
  },
  { art: KeysArt, text: "電腦：空白鍵發射，P 暫停" },
];

interface TankMenuProps {
  difficulty: Difficulty;
  onDifficulty: (d: Difficulty) => void;
  /** 還沒選過就停在玩到最遠的那一關 */
  picked: number | null;
  onPick: (n: number) => void;
  onStart: (n: number) => void;
}

export default function TankMenu({ difficulty, onDifficulty, picked, onPick, onStart }: TankMenuProps) {
  const hi = useSyncExternalStore(hiStore.subscribe, hiStore.get, hiStore.server);
  const progress = useSyncExternalStore(progressStore.subscribe, progressStore.get, progressStore.server);
  const stars = useSyncExternalStore(starsStore.subscribe, starsStore.get, starsStore.server);
  const unlocked = Math.min(STAGES.length, progress[difficulty]);
  const chosen = Math.min(picked ?? unlocked, unlocked);

  return (
    <RetroMenu
      title="坦克大戰"
      hint="守住老鷹，打倒所有敵車"
      screen={<StageMap key={chosen} n={chosen} />}
      headline={`第 ${chosen} 關　${STAGES[chosen - 1].name}`}
      facts={
        <>
          <Fact icon={<Icon name="trophy" size={20} />} label="最高分" value={hi[difficulty].toLocaleString()} />
          <Fact icon={<Star size={20} />} label="星星" value={`${totalStars(stars[difficulty])} / ${STAGES.length * 3}`} />
        </>
      }
      difficulty={{ value: difficulty, onChange: onDifficulty, options: DIFFS }}
      startLabel={`開始第 ${chosen} 關`}
      startTone="red"
      onStart={() => onStart(chosen)}
      help={HELP}
    >
      <StageGrid
        title="選關卡"
        note="紅框有大魔王。每關都可以拿 3 顆星"
        cells={STAGES.map((s, i) => ({
          n: i + 1,
          name: s.name,
          thumb: <StageMap n={i + 1} />,
          stars: stars[difficulty][i] ?? 0,
          boss: isBossStage(i),
        }))}
        unlocked={unlocked}
        chosen={chosen}
        onPick={onPick}
        onStart={onStart}
      />
    </RetroMenu>
  );
}
