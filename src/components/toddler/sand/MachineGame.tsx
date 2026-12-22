"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import HoldButton from "@/components/ui/HoldButton";
import { Icon, Star } from "@/components/ui/icons";
import { MenuShell, ResultCard, RoundButton, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { BUILD_PLANKS, starsFor, type MachineParts, type Plank } from "@/lib/sand/machine";
import { MACHINE_LEVELS, type MachineLevel } from "@/lib/sand/machineLevels";
import { freshBuild, loadBuild, loadStars, saveBuild, saveStars, totalStars, withStars } from "@/lib/sand/machineSave";
import { buzz } from "@/lib/utils/haptics";
import { BoardThumb, PartIcon } from "./MachineArt";
import { MachineView, type BuildTool, type MachineCallbacks } from "./machineView";

/** 比三顆星多給幾條木板，畫錯了也有得補 */
const SPARE_PLANKS = 3;

const BUILD_TOOLS: { id: BuildTool; label: string }[] = [
  { id: "plank", label: "木板" },
  { id: "wheel", label: "水車" },
  { id: "bucket", label: "桶子" },
  { id: "dyer", label: "染色圈" },
  { id: "erase", label: "拿掉" },
];

type Screen = { kind: "menu" } | { kind: "level"; index: number } | { kind: "build" };

/** 沙子機關：選關卡、過關、自己蓋。modeSwitch 是回到「玩沙」的切換鈕 */
export default function MachineGame({ modeSwitch }: { modeSwitch: ReactNode }) {
  const [screen, setScreen] = useState<Screen>({ kind: "menu" });
  const [stars, setStars] = useState(loadStars);

  if (screen.kind === "level") {
    const level = MACHINE_LEVELS[screen.index];
    return (
      <LevelPlay
        key={level.id}
        level={level}
        number={screen.index + 1}
        onMenu={() => setScreen({ kind: "menu" })}
        onNext={() => setScreen(screen.index + 1 < MACHINE_LEVELS.length ? { kind: "level", index: screen.index + 1 } : { kind: "build" })}
        onStars={(n) => {
          const next = withStars(stars, level.id, n);
          setStars(next);
          saveStars(next);
        }}
      />
    );
  }
  if (screen.kind === "build") return <BuildPlay onMenu={() => setScreen({ kind: "menu" })} />;

  return (
    <MenuShell
      title="沙子機關"
      hint="畫木板，把沙送進桶子"
      right={
        <span className="flex items-center gap-1 text-xl font-black" aria-label={`一共 ${totalStars(stars)} 顆星`}>
          <Star size={28} />
          {totalStars(stars)}
        </span>
      }
      aside={
        <>
          {modeSwitch}
          <ToyButton tone="orange" onClick={() => setScreen({ kind: "build" })}>
            <PartIcon id="wheel" size={34} />
            自己蓋機關
          </ToyButton>
        </>
      }
    >
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
        {MACHINE_LEVELS.map((l, i) => (
          <button
            key={l.id}
            type="button"
            className="toy flex flex-col gap-1 rounded-2xl p-1.5"
            style={toneVars("white")}
            aria-label={`第 ${i + 1} 關 ${l.title}，${stars[l.id] ?? 0} 顆星`}
            onClick={() => {
              audioManager.init();
              audioManager.pop();
              buzz();
              setScreen({ kind: "level", index: i });
            }}
          >
            <BoardThumb parts={l} />
            <span className="flex items-center justify-between px-1">
              <span className="text-lg font-black leading-none">{i + 1}</span>
              <span className="flex">
                {[1, 2, 3].map((n) => (
                  <Star key={n} size={18} on={(stars[l.id] ?? 0) >= n} />
                ))}
              </span>
            </span>
          </button>
        ))}
      </div>
    </MenuShell>
  );
}

/** 盤面的畫布；start 只在一開始用 */
function useMachine(start: () => { parts: MachineParts; planks: Plank[] }, options: { maxPlanks: number; build: boolean }, callbacks: MachineCallbacks) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<MachineView | null>(null);
  const latest = useRef({ start, options, callbacks });
  useEffect(() => {
    latest.current.callbacks = callbacks;
  });

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !canvasRef.current) return;
    const { start, options } = latest.current;
    const { parts, planks } = start();
    const view = new MachineView(
      canvasRef.current,
      {
        onChange: (n) => latest.current.callbacks.onChange(n),
        onWin: (n) => latest.current.callbacks.onWin(n),
      },
      parts,
      planks,
      options
    );
    viewRef.current = view;
    const measure = () => view.resize(wrapper.clientWidth, wrapper.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrapper);
    return () => {
      ro.disconnect();
      view.dispose();
      viewRef.current = null;
    };
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const board = (
    <div ref={wrapperRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          audioManager.init();
          if (viewRef.current?.down(e.pointerId, ...pos(e))) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => viewRef.current?.move(e.pointerId, ...pos(e))}
        onPointerUp={(e) => viewRef.current?.up(e.pointerId)}
        onPointerCancel={(e) => viewRef.current?.up(e.pointerId, true)}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
  return { board, viewRef };
}

function LevelPlay({
  level,
  number,
  onMenu,
  onNext,
  onStars,
}: {
  level: MachineLevel;
  number: number;
  onMenu: () => void;
  onNext: () => void;
  onStars: (stars: number) => void;
}) {
  const max = level.par + SPARE_PLANKS;
  const [used, setUsed] = useState(0);
  const [won, setWon] = useState<number | null>(null);
  const { board, viewRef } = useMachine(() => ({ parts: level, planks: [] }), { maxPlanks: max, build: false }, {
    onChange: setUsed,
    onWin: (n) => {
      const got = starsFor(n, level.par);
      setWon(got);
      onStars(got);
      audioManager.success();
      buzz("success");
    },
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      audioManager.speak(level.hint);
      // 第一關直接示範要畫在哪裡，不識字也看得懂
      if (number === 1) viewRef.current?.showHint(level.solution);
    }, 500);
    return () => clearTimeout(timer);
  }, [level, number, viewRef]);

  const again = () => {
    setWon(null);
    viewRef.current?.restart();
    audioManager.whoosh();
  };

  return (
    <div className="sandbox machine">
      <div className="relative min-w-0 min-h-0 overflow-hidden">
        {board}
        <div className="machine-title">
          <span className="machine-number">{number}</span>
          {level.title}
        </div>
        <RoundButton label="選關卡" icon="grid" className="sandbox-reset" onClick={onMenu} />
      </div>
      <div className="sandbox-bar">
        <div className="machine-info">
          <p className="machine-hint">{level.hint}</p>
          <div className="machine-planks" role="img" aria-label={`用了 ${used} 條木板，用 ${level.par} 條以內有三顆星`}>
            {Array.from({ length: max }, (_, i) => (
              <span key={i} data-used={i < used || undefined} data-par={i < level.par || undefined} />
            ))}
          </div>
        </div>
        <div className="sandbox-tools">
          <BarButton icon="undo" label="上一步" disabled={used === 0} onClick={() => viewRef.current?.undo()} />
          <BarButton icon="restart" label="重來" onClick={again} />
          <BarButton
            icon="help"
            label="提示"
            onClick={() => {
              viewRef.current?.showHint(level.solution);
              audioManager.speak(level.hint);
            }}
          />
        </div>
      </div>
      {won !== null && (
        <ResultCard
          title="機關成功！"
          message={won === 3 ? "好厲害，木板用得剛剛好" : `用 ${level.par} 條木板就有三顆星`}
          stars={won}
          actions={
            <>
              <ToyButton icon="restart" onClick={again}>
                再玩一次
              </ToyButton>
              <ToyButton tone="green" icon="next" onClick={onNext}>
                {number < MACHINE_LEVELS.length ? "下一關" : "自己蓋機關"}
              </ToyButton>
            </>
          }
        />
      )}
    </div>
  );
}

function BuildPlay({ onMenu }: { onMenu: () => void }) {
  const [tool, setTool] = useState<BuildTool>("plank");
  const save = () => {
    const view = viewRef.current;
    if (view) saveBuild({ parts: view.parts, planks: view.planks });
  };
  const { board, viewRef } = useMachine(loadBuild, { maxPlanks: BUILD_PLANKS, build: true }, { onChange: save, onWin: () => {} });

  return (
    <div className="sandbox machine">
      <div className="relative min-w-0 min-h-0 overflow-hidden">
        {board}
        <div className="machine-title">自己蓋</div>
        <RoundButton label="選關卡" icon="grid" className="sandbox-reset" onClick={onMenu} />
      </div>
      <div className="sandbox-bar">
        <div className="sandbox-tools">
          {BUILD_TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === tool}
              className="sandbox-tool"
              onClick={() => {
                setTool(t.id);
                if (viewRef.current) viewRef.current.tool = t.id;
                audioManager.pop();
                buzz();
              }}
            >
              {t.id === "erase" ? <Icon name="trash" size={34} /> : <PartIcon id={t.id} />}
              <span>{t.label}</span>
            </button>
          ))}
          <HoldButton
            onHold={() => {
              viewRef.current?.replace(freshBuild());
              audioManager.whoosh();
            }}
            label="按住換一個新的機關"
            hint="按住重來"
            hintSide="left"
            className="machine-fresh"
          >
            <Icon name="restart" size={26} />
          </HoldButton>
        </div>
      </div>
    </div>
  );
}

function BarButton({ icon, label, disabled, onClick }: { icon: "undo" | "restart" | "help"; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="sandbox-tool toy" style={toneVars("white")} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={30} />
      <span>{label}</span>
    </button>
  );
}
