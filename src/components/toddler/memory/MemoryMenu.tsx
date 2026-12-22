import { MenuShell, Segmented } from "@/components/ui/kit";
import { Stars } from "@/components/ui/icons";
import { TONES, toneVars } from "@/components/ui/tones";
import { MEMORY_LEVELS } from "@/components/toddler/memory/memoryLevels";
import { MEMORY_DIFFICULTIES, pairsFor, type MemoryDifficulty } from "@/lib/memory/deck";
import { MEMORY_MODES, progressKey, type MemoryMode, type MemoryProgress } from "@/lib/memory/game";

const DIFFICULTY_OPTIONS = MEMORY_DIFFICULTIES.map((d) => ({ value: d.id, label: d.label }));
const MODE_OPTIONS = MEMORY_MODES.map((m) => ({ value: m.id, label: m.label }));
const PLAYER_OPTIONS = [
  { value: 1 as const, label: "一個人" },
  { value: 2 as const, label: "兩個人" },
];

/** 選關卡：難度、玩法、人數，和六個關卡 */
export default function MemoryMenu({
  difficulty,
  mode,
  players,
  progress,
  onDifficulty,
  onMode,
  onPlayers,
  onStart,
}: {
  difficulty: MemoryDifficulty;
  mode: MemoryMode;
  players: 1 | 2;
  progress: MemoryProgress;
  onDifficulty: (d: MemoryDifficulty) => void;
  onMode: (m: MemoryMode) => void;
  onPlayers: (n: 1 | 2) => void;
  onStart: (levelIdx: number) => void;
}) {
  const diff = MEMORY_DIFFICULTIES.find((d) => d.id === difficulty)!;
  return (
    <MenuShell
      title="記憶翻牌"
      hint={players === 2 ? "輪流翻，看誰找到比較多對" : mode === "shadow" ? "找出這是誰的影子" : "找出兩張一樣的"}
      aside={
        <>
          <Segmented label="難度" options={DIFFICULTY_OPTIONS} value={difficulty} onChange={onDifficulty} />
          <div className="flex flex-wrap gap-2.5 [&>*]:flex-1">
            <Segmented label="玩法" options={MODE_OPTIONS} value={mode} onChange={onMode} tone="purple" />
            <Segmented label="幾個人玩" options={PLAYER_OPTIONS} value={players} onChange={onPlayers} tone="orange" />
          </div>
        </>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {MEMORY_LEVELS.map((lv, i) => {
          const rec = progress[progressKey(lv.id, difficulty, mode)];
          return (
            <button
              key={lv.id}
              type="button"
              onClick={() => onStart(i)}
              className="toy flex flex-col items-center rounded-3xl p-2 pb-2.5"
              style={toneVars(lv.tone)}
            >
              {/* 這一關會出現的圖，先看三個 */}
              <span className="flex w-full justify-center rounded-2xl py-2" style={{ background: TONES[lv.tone].soft }}>
                {lv.items.slice(0, 3).map((it, k) => (
                  <span
                    key={it.id}
                    className="-mx-0.5 flex h-13 w-13 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm"
                    style={{ rotate: `${(k - 1) * 7}deg`, zIndex: k === 1 ? 1 : 0 }}
                  >
                    {mode === "shadow" && k === 1 ? it.renderShadow(42) : it.render(42)}
                  </span>
                ))}
              </span>
              <span className="mt-1.5 text-xl font-black leading-tight">{lv.title}</span>
              <span className="mt-1 flex items-center rounded-full bg-white px-2.5 py-1 text-ink">
                <Stars n={rec?.stars ?? 0} size={18} />
              </span>
              <span className="mt-1 text-xs font-bold">
                {pairsFor(lv.items.length, diff)} 對{rec ? `・最少 ${rec.tries} 次` : ""}
              </span>
            </button>
          );
        })}
      </div>
    </MenuShell>
  );
}
