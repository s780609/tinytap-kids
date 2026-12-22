"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import HoldButton from "@/components/ui/HoldButton";
import { Icon, type IconName } from "@/components/ui/icons";
import { MenuShell, ResultCard, RoundButton, Sheet, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { BOTTLE_COLS, BOTTLE_ROWS, BOTTLES, createBottle, decodeSand, ENOUGH, RAINBOW, SAND_DYES, type BottleShape } from "@/lib/sand/bottle";
import { addToShelf, loadDraft, loadShelf, saveDraft, saveShelf, type SavedBottle } from "@/lib/sand/bottleShelf";
import { buzz } from "@/lib/utils/haptics";
import { drawStillBottle, HEAD_ROOM, SIDE_ROOM } from "./bottleSprites";
import { BottleView, type BottleCallbacks, type BottleTool } from "./bottleView";
import { usePlayCanvas } from "./usePlayCanvas";

const shapeOf = (id: string) => BOTTLES.find((b) => b.id === id) ?? BOTTLES[0];
const RAINBOW_CSS = `conic-gradient(${[...SAND_DYES.slice(0, 7), SAND_DYES[0]].map((d) => d.hex).join(",")})`;

type Screen = { kind: "menu" } | { kind: "fill"; shape: BottleShape; sand?: string };

/** 彩色沙瓶：選瓶子、倒沙、做花紋、蓋蓋子，做好的放在架子上 */
export default function BottleGame({ modeSwitch }: { modeSwitch: ReactNode }) {
  const [screen, setScreen] = useState<Screen>({ kind: "menu" });
  const [shelf, setShelf] = useState(loadShelf);
  const [draft, setDraft] = useState(loadDraft);
  const [looking, setLooking] = useState<SavedBottle | null>(null);

  const keepDraft = (next: SavedBottle | null) => {
    setDraft(next);
    saveDraft(next);
  };
  const keepShelf = (next: SavedBottle[]) => {
    setShelf(next);
    return saveShelf(next);
  };
  const open = (next: Screen) => {
    audioManager.init();
    audioManager.pop();
    buzz();
    setScreen(next);
  };

  if (screen.kind === "fill") {
    return (
      <FillBottle
        shape={screen.shape}
        sand={screen.sand}
        onMenu={() => setScreen({ kind: "menu" })}
        onDraft={(sand) => keepDraft(sand ? { id: 0, shape: screen.shape.id, sand } : null)}
        onFinish={(sand) => {
          keepDraft(null);
          return keepShelf(addToShelf(shelf, screen.shape.id, sand));
        }}
      />
    );
  }

  return (
    <MenuShell
      title="彩色沙瓶"
      hint="選一個瓶子，倒進彩色沙"
      aside={
        <>
          {modeSwitch}
          {draft && (
            <ToyButton tone="orange" onClick={() => open({ kind: "fill", shape: shapeOf(draft.shape), sand: draft.sand })}>
              <StillBottle shape={draft.shape} sand={draft.sand} className="w-9" />
              繼續做這一瓶
            </ToyButton>
          )}
        </>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        {BOTTLES.map((b) => (
          <button
            key={b.id}
            type="button"
            className="toy flex flex-col items-center gap-1 rounded-2xl p-2"
            style={toneVars("white")}
            onClick={() => open({ kind: "fill", shape: b })}
          >
            <StillBottle shape={b.id} className="w-full max-w-32" />
            <span className="text-base font-black leading-tight">{b.label}</span>
          </button>
        ))}
      </div>
      {shelf.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl font-black">我的架子</h2>
          <div className="bottle-shelf">
            {shelf.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-label={`看看做好的${shapeOf(b.shape).label}`}
                onClick={() => {
                  setLooking(b);
                  audioManager.init();
                  audioManager.ding();
                  buzz();
                }}
              >
                <StillBottle shape={b.shape} sand={b.sand} capped className="w-full" />
              </button>
            ))}
          </div>
        </section>
      )}
      {looking && (
        <Sheet title={shapeOf(looking.shape).label} onClose={() => setLooking(null)}>
          <StillBottle shape={looking.shape} sand={looking.sand} capped className="bottle-big" />
          <div className="mt-3 flex items-center justify-center gap-3">
            <HoldButton
              onHold={() => {
                keepShelf(shelf.filter((b) => b.id !== looking.id));
                setLooking(null);
                audioManager.whoosh();
              }}
              label="按住把這一瓶拿掉"
              hint="按住拿掉"
            >
              <Icon name="trash" size={26} />
            </HoldButton>
          </div>
        </Sheet>
      )}
    </MenuShell>
  );
}

function StillBottle({ shape, sand, capped = false, className = "" }: { shape: string; sand?: string; capped?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const bottle = createBottle(shapeOf(shape));
    if (sand) decodeSand(bottle, sand);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(3, 0, 0, 3, SIDE_ROOM * 3, HEAD_ROOM * 3);
    drawStillBottle(ctx, bottle, capped);
  }, [shape, sand, capped]);
  return (
    <canvas
      ref={ref}
      width={(BOTTLE_COLS + SIDE_ROOM * 2) * 3}
      height={(BOTTLE_ROWS + HEAD_ROOM + SIDE_ROOM) * 3}
      className={`block h-auto ${className}`}
      aria-hidden
    />
  );
}

const useBottle = (shape: BottleShape, sand: string | undefined, callbacks: BottleCallbacks) =>
  usePlayCanvas<BottleView, BottleCallbacks>(
    (canvas, latest) => new BottleView(canvas, { onChange: (f, u) => latest().onChange(f, u), onDone: (s) => latest().onDone(s) }, shape, sand),
    callbacks
  );

function FillBottle({
  shape,
  sand,
  onMenu,
  onDraft,
  onFinish,
}: {
  shape: BottleShape;
  sand?: string;
  onMenu: () => void;
  /** 做到一半的沙；空的是 null */
  onDraft: (sand: string | null) => void;
  /** 放上架子，存得進去才回傳 true */
  onFinish: (sand: string) => boolean;
}) {
  const [tool, setTool] = useState<BottleTool>(0);
  const [fill, setFill] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [capping, setCapping] = useState(false);
  const [done, setDone] = useState<{ sand: string; saved: boolean } | null>(null);
  const { board, viewRef } = useBottle(shape, sand, {
    onChange: (f, u) => {
      setFill(f);
      setCanUndo(u);
    },
    onDone: (s) => setDone({ sand: s, saved: onFinish(s) }),
  });

  useEffect(() => {
    const timer = setTimeout(() => audioManager.speak("選一個顏色，按住瓶子倒沙"), 500);
    return () => clearTimeout(timer);
  }, []);

  // 切到別的 app 或直接關掉也不會不見
  const saveHalf = useRef(() => {});
  useEffect(() => {
    saveHalf.current = () => {
      const view = viewRef.current;
      if (view && !capping) onDraft(fill > 0 ? view.current : null);
    };
  });
  useEffect(() => {
    const save = () => document.hidden && saveHalf.current();
    document.addEventListener("visibilitychange", save);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", save);
      window.removeEventListener("pagehide", save);
    };
  }, []);

  const hold = (t: BottleTool) => {
    setTool(t);
    if (viewRef.current) viewRef.current.tool = t;
    audioManager.init();
    audioManager.pop();
    buzz();
  };
  const colors = [...SAND_DYES.map((d) => ({ label: d.label, css: d.hex as string })), { label: "彩虹", css: RAINBOW_CSS }];

  return (
    <div className="sandbox machine">
      <div className="relative min-w-0 min-h-0 overflow-hidden">
        {board}
        <div className="machine-title">{shape.label}</div>
        <RoundButton
          label="選瓶子"
          icon="grid"
          className="sandbox-reset"
          onClick={() => {
            saveHalf.current();
            onMenu();
          }}
        />
        {fill === 0 && <p className="bottle-hint">按住瓶子倒沙</p>}
      </div>
      <div className="sandbox-bar">
        <div className="bottle-colors" role="group" aria-label="沙的顏色">
          {colors.map((c, i) => (
            <button
              key={c.label}
              type="button"
              aria-label={i === RAINBOW ? "彩虹沙" : `${c.label}的沙`}
              aria-pressed={tool === i}
              style={{ background: c.css }}
              onClick={() => hold(i)}
            />
          ))}
          <button type="button" className="bottle-stick" aria-label="棒子，在瓶子上畫花紋" aria-pressed={tool === "stick"} onClick={() => hold("stick")}>
            <svg viewBox="0 0 40 24" width={40} height={24} aria-hidden>
              <path d="M5 18c4-9 7 4 11-3s6 3 9-3" fill="none" stroke="#F0525A" strokeWidth="3.4" strokeLinecap="round" />
              <path d="M24 13 35 4" stroke="#1E2F5C" strokeWidth="6" strokeLinecap="round" />
              <path d="M24 13 35 4" stroke="#F2A65A" strokeWidth="3.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="sandbox-tools">
          <BottleButton icon="undo" label="上一步" disabled={!canUndo || capping} onClick={() => viewRef.current?.undo()} />
          <BottleButton icon="dice" label="搖一搖" disabled={fill === 0 || capping} onClick={() => viewRef.current?.shake()} />
          <BottleButton
            icon="check"
            label="蓋蓋子"
            tone="green"
            disabled={fill < ENOUGH || capping}
            onClick={() => {
              // 正在搖的時候蓋不了
              if (viewRef.current?.cap()) setCapping(true);
            }}
          />
        </div>
      </div>
      {done && (
        <ResultCard
          title="做好了！"
          message={done.saved ? "放到我的架子上了" : "這台裝置存不下，先拍張照片吧"}
          art={<StillBottle shape={shape.id} sand={done.sand} capped className="bottle-big" />}
          actions={
            <ToyButton tone="green" icon="next" onClick={onMenu}>
              再做一瓶
            </ToyButton>
          }
        />
      )}
    </div>
  );
}

function BottleButton({ icon, label, tone = "white", disabled, onClick }: { icon: IconName; label: string; tone?: "white" | "green"; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className="sandbox-tool toy" style={toneVars(tone)} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={30} />
      <span>{label}</span>
    </button>
  );
}
