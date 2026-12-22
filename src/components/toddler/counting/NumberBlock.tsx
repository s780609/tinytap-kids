import { toneVars, type Tone } from "@/components/ui/tones";
import { dotRows } from "@/lib/counting/counting";

/** 數字下面同樣數量的點點，像骰子一樣：看到 3 就看到三個 */
export function Dots({ n }: { n: number }) {
  return (
    <span className="count-dots" aria-hidden>
      {dotRows(n).map((c, r) => (
        <span key={r} className="flex justify-center gap-[0.32em]">
          {Array.from({ length: c }, (_, i) => (
            <span key={i} className="count-dot" />
          ))}
        </span>
      ))}
    </span>
  );
}

/** 選答案的數字積木 */
export function NumberBlock({
  n,
  tone,
  state,
  onPick,
}: {
  n: number;
  tone: Tone;
  /** right 答對了、hint 提示就是這個、wrong 剛答錯在搖、out 答錯過不能再選 */
  state: "idle" | "right" | "hint" | "wrong" | "out";
  onPick: (e: { clientX: number; clientY: number }) => void;
}) {
  const out = state === "out" || state === "wrong";
  return (
    <button
      type="button"
      aria-label={`${n}`}
      aria-disabled={out}
      onPointerDown={onPick}
      onClick={(e) => {
        // 鍵盤按的
        if (e.detail === 0) onPick({ clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 });
      }}
      data-state={state}
      className={`toy count-block ${state === "wrong" ? "animate-wobble" : ""}`}
      style={toneVars(state === "right" || state === "hint" ? "green" : out ? "white" : tone)}
    >
      <span className="count-digit">{n}</span>
      <Dots n={n} />
    </button>
  );
}
