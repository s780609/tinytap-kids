import { Icon, Star } from "@/components/ui/icons";
import { MenuShell, Segmented } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import type { PuzzleTheme } from "@/components/toddler/puzzle/theme";
import { LEVELS } from "@/lib/dino/puzzle";
import { puzzleKey, type PuzzleProgress } from "@/lib/dino/progress";

const PIECE_OPTIONS = LEVELS.map((lv, i) => ({ value: i, label: lv.cols * lv.rows }));
const SPIN_OPTIONS = [
  { value: 0, label: "正的" },
  { value: 1, label: "要轉一轉" },
];

/** 選一張圖：主題、片數、碎片要不要轉，和十二張圖 */
export default function PuzzleMenu({
  themes,
  themeIdx,
  level,
  spin,
  progress,
  onTheme,
  onLevel,
  onSpin,
  onStart,
}: {
  themes: PuzzleTheme[];
  themeIdx: number;
  level: number;
  spin: boolean;
  progress: PuzzleProgress;
  onTheme: (i: number) => void;
  onLevel: (i: number) => void;
  onSpin: (on: boolean) => void;
  onStart: (item: number) => void;
}) {
  const theme = themes[themeIdx];
  return (
    <MenuShell
      title="拼圖"
      hint="選一張圖來拼"
      scene={theme.scene}
      aside={
        <>
          <Segmented
            label="哪一種圖"
            tone={theme.tone}
            value={themeIdx}
            onChange={onTheme}
            options={themes.map((t, i) => ({
              value: i,
              label: t.title,
              icon: <t.Art id={t.items[0].id} className="h-8 w-8 shrink-0 rounded-lg" />,
            }))}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="puzzle-option">
              <span className="puzzle-option-label">幾片</span>
              <Segmented label="幾片" tone="orange" options={PIECE_OPTIONS} value={level} onChange={onLevel} />
            </div>
            <div className="puzzle-option">
              <span className="puzzle-option-label">碎片</span>
              <Segmented label="碎片" tone="purple" options={SPIN_OPTIONS} value={spin ? 1 : 0} onChange={(v) => onSpin(v === 1)} />
            </div>
          </div>
        </>
      }
    >
      <div className="puzzle-pics">
        {theme.items.map((d, i) => {
          const rec = progress[puzzleKey(theme.id, d.id)];
          return (
            <button key={d.id} type="button" onClick={() => onStart(i)} className="toy flex flex-col rounded-3xl p-1.5" style={toneVars("white")}>
              <theme.Art id={d.id} className="aspect-square w-full rounded-[1.1rem]" />
              <span className="w-full py-1.5 text-center text-xl leading-tight font-black">{d.name}</span>
              {rec && (
                <span className="puzzle-badge">
                  <Star size={18} />
                  {rec.pieces} 片
                  {rec.spin && <Icon name="restart" size={14} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </MenuShell>
  );
}
