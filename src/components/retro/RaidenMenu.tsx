"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icons";
import type { Difficulty } from "@/lib/raiden/constants";
import { DIFFICULTIES } from "@/lib/raiden/difficulty";
import { createStage, startCarry, step } from "@/lib/raiden/sim";
import { STAGES } from "@/lib/raiden/stages";
import { parseHiScores, parseProgress, type DiffMap } from "@/lib/tank/score";
import RetroMenu, { Fact, PixelCanvas, StageGrid } from "./RetroMenu";
import { BombIcon, MedalIcon, OrbIcon } from "./RaidenHud";
import { DragArt, KeysArt, StickArt } from "./controlArt";
import { drawGame } from "./raidenRender";
import type { Sprites } from "./raidenSprites";
import { makeStore } from "./store";

const HI_FALLBACK: DiffMap = { classic: 0, easy: 0 };
const PROGRESS_FALLBACK: DiffMap = { classic: 1, easy: 1 };
export const hiStore = makeStore("tinytap-raiden-hi", parseHiScores, HI_FALLBACK);
export const progressStore = makeStore("tinytap-raiden-progress", parseProgress, PROGRESS_FALLBACK);

const DIFFS = [
  { value: "classic", label: "經典", desc: "3 條命，被打中武器會變弱" },
  { value: "easy", label: "輕鬆", desc: "5 條命，敵人子彈比較少、比較慢" },
] as const satisfies readonly { value: Difficulty; label: string; desc: string }[];

export const diffLabel = (d: Difficulty) => DIFFS.find((o) => o.value === d)!.label;

/** 這一關的樣子；ticks 是先讓遊戲自己跑多久（畫面上才有敵機和子彈） */
function StageView({ sp, n, ticks = 0 }: { sp: Sprites; n: number; ticks?: number }) {
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const cfg = DIFFICULTIES.easy;
      const s = createStage(cfg, n - 1, startCarry(cfg), 7);
      s.player.y -= 30;
      for (let i = 0; i < ticks; i++) {
        s.player.invuln = 2;
        step(s, { tx: null, ty: null, dx: 0, dy: 0, bomb: false }, []);
      }
      s.player.invuln = 0;
      drawGame(ctx, s, sp);
    },
    [sp, n, ticks]
  );
  return <PixelCanvas width={240} height={320} draw={draw} />;
}

const HELP = [
  { art: StickArt, text: "搖桿往哪推，飛機就往哪飛，推越遠越快" },
  { art: DragArt, text: "也可以在畫面上按住拖，飛機跟著手指走" },
  { art: <BombIcon size={36} />, text: "子彈會自己發射。危險時按炸彈，敵人的子彈全部消失" },
  {
    art: (
      <span className="flex gap-1">
        <OrbIcon color="#F2545B" />
        <OrbIcon color="#3D8BFD" />
        <OrbIcon color="#B06BE0" />
      </span>
    ),
    text: "武器球會變色：紅色散彈、藍色雷射、紫色會追敵人。一直撿同一色會變強",
  },
  { art: <MedalIcon size={34} />, text: "連續撿到勳章，分數越來越高，漏掉一個就重來" },
  { art: KeysArt, text: "電腦：空白鍵放炸彈，P 暫停" },
];

interface RaidenMenuProps {
  sprites: Sprites | null;
  loadFailed: boolean;
  difficulty: Difficulty;
  onDifficulty: (d: Difficulty) => void;
  picked: number;
  onPick: (n: number) => void;
  onStart: (n: number) => void;
}

export default function RaidenMenu({ sprites, loadFailed, difficulty, onDifficulty, picked, onPick, onStart }: RaidenMenuProps) {
  const hi = useSyncExternalStore(hiStore.subscribe, hiStore.get, hiStore.server);
  const progress = useSyncExternalStore(progressStore.subscribe, progressStore.get, progressStore.server);
  const unlocked = Math.min(STAGES.length, progress[difficulty]);
  const chosen = Math.min(picked, unlocked);
  return (
    <RetroMenu
      title="復古雷電"
      hint="開戰機突破五道防線"
      screen={sprites && <StageView key={chosen} sp={sprites} n={chosen} ticks={330} />}
      headline={`第 ${chosen} 關　${STAGES[chosen - 1].name}`}
      facts={
        <>
          <Fact icon={<Icon name="trophy" size={20} />} label="最高分" value={hi[difficulty].toLocaleString()} />
          <Fact icon={<Icon name="next" size={20} />} label="最遠" value={`第 ${unlocked} 關`} />
        </>
      }
      difficulty={{ value: difficulty, onChange: onDifficulty, options: DIFFS }}
      startLabel={sprites ? `開始第 ${chosen} 關` : loadFailed ? "圖片載入失敗" : "載入中"}
      startTone="red"
      startDisabled={!sprites}
      onStart={() => onStart(chosen)}
      help={HELP}
    >
      {loadFailed && <p className="mb-3 text-base font-bold text-[#FFCA3A]">飛機的圖載不下來，檢查網路後重新整理一次。</p>}
      <StageGrid
        title="選關卡"
        note={unlocked > 1 ? "從後面的關卡開始，武器從 1 級重新練" : "打完一關就會打開下一關"}
        cells={STAGES.map((s, i) => ({ n: i + 1, name: s.name, thumb: sprites && <StageView sp={sprites} n={i + 1} /> }))}
        unlocked={unlocked}
        chosen={chosen}
        onPick={onPick}
        onStart={(n) => sprites && onStart(n)}
      />
    </RetroMenu>
  );
}
