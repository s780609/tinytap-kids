"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import HoldButton from "@/components/ui/HoldButton";
import { Icon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import BottleGame from "./sand/BottleGame";
import MachineGame from "./sand/MachineGame";
import { Sandbox } from "./sand/sandbox";
import ToolIcon from "./sand/ToolIcon";
import ZenGame from "./sand/ZenGame";
import { TOOL_GROUPS, type SandTool, type ToolGroup } from "./sand/tools";

type Mode = "free" | "machine" | "bottle" | "zen";

/** 玩沙沙：自由玩沙、畫木板的沙子機關、彩色沙瓶、沙畫 */
export default function SandGame() {
  const { settings } = useSettings();
  const [mode, setMode] = useState<Mode>("free");
  /** 沙畫第一次打開才準備，之後跟沙盤一樣一直留著 */
  const [zenOpened, setZenOpened] = useState(false);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const modeSwitch = (
    <Segmented
      label="玩法"
      tone="orange"
      value={mode}
      onChange={(m) => {
        setMode(m);
        if (m === "zen") setZenOpened(true);
        audioManager.pop();
        buzz();
      }}
      options={[
        { value: "free", label: "玩沙" },
        { value: "machine", label: "機關" },
        { value: "bottle", label: "沙瓶" },
        { value: "zen", label: "沙畫" },
      ]}
    />
  );
  // 去玩別的時，沙盤和沙畫只是藏起來，回來還在
  return (
    <>
      <FreeSand modeSwitch={modeSwitch} active={mode === "free"} />
      {mode === "machine" && <MachineGame modeSwitch={modeSwitch} />}
      {mode === "bottle" && <BottleGame modeSwitch={modeSwitch} />}
      {zenOpened && <ZenGame modeSwitch={modeSwitch} active={mode === "zen"} />}
    </>
  );
}

function FreeSand({ modeSwitch, active }: { modeSwitch: ReactNode; active: boolean }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sandboxRef = useRef<Sandbox | null>(null);
  const [group, setGroup] = useState<ToolGroup>(TOOL_GROUPS[0]);
  /** 每一類上次拿的工具，切回來時直接拿著它 */
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(TOOL_GROUPS.map((g) => [g.id, g.tools[0].id]))
  );
  const held = picked[group.id];

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !canvasRef.current) return;
    const sandbox = new Sandbox(canvasRef.current);
    sandboxRef.current = sandbox;
    const measure = () => sandbox.resize(wrapper.clientWidth, wrapper.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrapper);
    return () => {
      ro.disconnect();
      sandbox.dispose();
      sandboxRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (sandboxRef.current) sandboxRef.current.paused = !active;
  }, [active]);

  useEffect(() => {
    const tool = group.tools.find((t) => t.id === held);
    if (sandboxRef.current && tool && "mode" in tool) sandboxRef.current.mode = tool.mode;
  }, [group, held]);

  const pick = (tool: SandTool) => {
    audioManager.init();
    buzz();
    if ("action" in tool) {
      sandboxRef.current?.act(tool.action);
      return;
    }
    setPicked((prev) => ({ ...prev, [group.id]: tool.id }));
    audioManager.pop();
  };

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    audioManager.init();
    if (sandboxRef.current?.down(e.pointerId, ...pos(e))) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) =>
    sandboxRef.current?.move(e.pointerId, ...pos(e));
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => sandboxRef.current?.up(e.pointerId);

  return (
    <div className="sandbox" style={active ? undefined : { display: "none" }}>
      <div ref={wrapperRef} className="relative min-w-0 min-h-0 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onContextMenu={(e) => e.preventDefault()}
        />
        <div className="sandbox-mode">{modeSwitch}</div>
        {/* 要按住才會重來：蓋好的城堡不會被亂按弄不見 */}
        <HoldButton
          onHold={() => sandboxRef.current?.reset()}
          label="按住換一盤新的沙"
          hint="按住重來"
          hintSide="left"
          className="sandbox-reset"
        >
          <Icon name="restart" size={26} />
        </HoldButton>
      </div>

      <div className="sandbox-bar">
        <div className="segmented" role="radiogroup" aria-label="要玩什麼" style={toneVars("orange")}>
          {TOOL_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={g === group}
              className="segment"
              data-on={g === group || undefined}
              onClick={() => {
                setGroup(g);
                audioManager.pop();
                buzz();
              }}
            >
              <ToolIcon id={g.icon} size={26} />
              <span>{g.label}</span>
            </button>
          ))}
        </div>
        <div className="sandbox-tools">
          {group.tools.map((t) => {
            const action = "action" in t;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={action ? undefined : t.id === held}
                className={`sandbox-tool ${action ? "toy" : ""}`}
                style={action ? toneVars("white") : undefined}
                onClick={() => pick(t)}
              >
                <ToolIcon id={t.id} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
