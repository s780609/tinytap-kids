"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import HoldButton from "@/components/ui/HoldButton";
import { Icon } from "@/components/ui/icons";
import { RoundButton, Segmented, Sheet, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { addAndSave, loadGallery, removeFromGallery, saveGallery, type GalleryItem } from "@/lib/drawing/gallery";
import { SAND_DYES } from "@/lib/sand/bottle";
import { PROPS, STAMPS, type Pen, type PropId, type StampId } from "@/lib/sand/zen";
import { buzz } from "@/lib/utils/haptics";
import { usePlayCanvas } from "./usePlayCanvas";
import { drawPen, drawProp, NATURAL_SAND } from "./zenSprites";
import { ZenView, type ZenCallbacks, type ZenTool } from "./zenView";

const GALLERY_KEY = "tinytap-sand-paintings";
const GALLERY_LIMIT = 8;

const PENS: { id: Pen; label: string }[] = [
  { id: "finger", label: "手指" },
  { id: "rake", label: "耙子" },
  { id: "stick", label: "小棒" },
  { id: "brush", label: "抹平" },
];
const COLORS = [{ label: "原本的沙", hex: NATURAL_SAND }, ...SAND_DYES.map((d) => ({ label: `${d.label}的沙`, hex: d.hex as string }))];

type Group = ZenTool["kind"];
const GROUPS: { value: Group; label: string }[] = [
  { value: "pen", label: "畫線" },
  { value: "stamp", label: "壓印" },
  { value: "sand", label: "彩沙" },
  { value: "prop", label: "擺飾" },
];

/** 沙畫：從上往下看一盤沙。切去玩別的時 active 是 false，畫到一半的沙還在 */
export default function ZenGame({ modeSwitch, active }: { modeSwitch: ReactNode; active: boolean }) {
  const [group, setGroup] = useState<Group>("pen");
  /** 每一類上次拿的工具 */
  const [held, setHeld] = useState<Record<Group, ZenTool>>({
    pen: { kind: "pen", pen: "finger" },
    stamp: { kind: "stamp", id: "heart" },
    sand: { kind: "sand", color: 5 },
    prop: { kind: "prop", id: "stone" },
  });
  const [canUndo, setCanUndo] = useState(false);
  const [roomy, setRoomy] = useState(false);
  const [album, setAlbum] = useState(false);
  const tool = held[group];
  const { board, viewRef } = usePlayCanvas<ZenView, ZenCallbacks>(
    (canvas, latest) => new ZenView(canvas, { onChange: (u) => latest().onChange(u), onRoomy: (r) => latest().onRoomy(r) }),
    { onChange: setCanUndo, onRoomy: setRoomy }
  );

  useEffect(() => {
    if (viewRef.current) viewRef.current.paused = !active;
  }, [active, viewRef]);
  useEffect(() => {
    if (viewRef.current) viewRef.current.tool = tool;
  }, [tool, viewRef]);

  const pick = (next: ZenTool) => {
    setHeld((prev) => ({ ...prev, [next.kind]: next }));
    audioManager.init();
    audioManager.pop();
    buzz();
  };

  return (
    <div className="sandbox" style={active ? undefined : { display: "none" }}>
      <div className="relative min-w-0 min-h-0 overflow-hidden">
        {board}
        <div className={`sandbox-mode ${roomy ? "zen-roomy" : ""}`}>{modeSwitch}</div>
        <RoundButton
          label="我的沙畫"
          icon="image"
          className="sandbox-reset"
          onClick={() => {
            audioManager.init();
            audioManager.pop();
            setAlbum(true);
          }}
        />
      </div>
      <div className="sandbox-bar zen-bar">
        <div className="zen-groups">
          <Segmented
            label="要做什麼"
            tone="orange"
            value={group}
            onChange={(g) => {
              setGroup(g);
              audioManager.pop();
              buzz();
            }}
            options={GROUPS}
          />
          <RoundButton label="上一步" icon="undo" disabled={!canUndo} onClick={() => viewRef.current?.undo()} />
        </div>
        {group === "sand" ? (
          <div className="zen-colors" role="group" aria-label="沙的顏色">
            {COLORS.map((c, i) => (
              <button
                key={c.label}
                type="button"
                aria-label={c.label}
                aria-pressed={tool.kind === "sand" && tool.color === i}
                style={{ background: c.hex }}
                onClick={() => pick({ kind: "sand", color: i })}
              />
            ))}
          </div>
        ) : (
          <div className="sandbox-tools">
            {group === "pen" &&
              PENS.map((p) => (
                <ToolButton key={p.id} label={p.label} on={tool.kind === "pen" && tool.pen === p.id} onClick={() => pick({ kind: "pen", pen: p.id })}>
                  <ZenIcon kind="pen" id={p.id} />
                </ToolButton>
              ))}
            {group === "pen" && (
              <button type="button" className="sandbox-tool toy" style={toneVars("white")} onClick={() => viewRef.current?.fresh()}>
                <Icon name="restart" size={30} />
                <span>換新沙</span>
              </button>
            )}
            {group === "stamp" &&
              STAMPS.map((s) => (
                <ToolButton key={s.id} label={s.label} on={tool.kind === "stamp" && tool.id === s.id} onClick={() => pick({ kind: "stamp", id: s.id })}>
                  <ZenIcon kind="stamp" id={s.id} />
                </ToolButton>
              ))}
            {group === "prop" &&
              PROPS.map((p) => (
                <ToolButton key={p.id} label={p.label} on={tool.kind === "prop" && tool.id === p.id} onClick={() => pick({ kind: "prop", id: p.id })}>
                  <ZenIcon kind="prop" id={p.id} />
                </ToolButton>
              ))}
          </div>
        )}
      </div>
      {album && <Album photo={() => viewRef.current?.photo() ?? null} onClose={() => setAlbum(false)} />}
    </div>
  );
}

function ToolButton({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sandbox-tool" aria-pressed={on} onClick={onClick}>
      {children}
      <span>{label}</span>
    </button>
  );
}

/** 現在這盤沙存成照片，還有以前存的 */
function Album({ photo, onClose }: { photo: () => { data: string; w: number; h: number } | null; onClose: () => void }) {
  const [items, setItems] = useState(() => loadGallery(window.localStorage, GALLERY_KEY));
  const [now] = useState(photo);
  const [state, setState] = useState<"new" | "saved" | "full">("new");
  const [open, setOpen] = useState<GalleryItem | null>(null);

  const save = () => {
    if (!now) return;
    const item: GalleryItem = { id: `${Date.now()}`, at: Date.now(), ...now };
    const result = addAndSave(window.localStorage, items, item, GALLERY_LIMIT, GALLERY_KEY);
    setItems(result.items);
    setState(result.saved ? "saved" : "full");
    if (result.saved) {
      audioManager.success();
      buzz("success");
    } else audioManager.bubble();
  };
  const download = (data: string) => {
    const a = document.createElement("a");
    a.href = data;
    a.download = `沙畫-${new Date().toISOString().slice(0, 10)}.jpg`;
    a.click();
    audioManager.ding();
  };

  if (open) {
    return (
      <Sheet title="我的沙畫" onClose={() => setOpen(null)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={open.data} alt="存起來的沙畫" className="zen-photo" />
        <div className="mt-3 flex items-center justify-center gap-4">
          <ToyButton icon="download" onClick={() => download(open.data)}>
            下載
          </ToyButton>
          <HoldButton
            onHold={() => {
              setItems(saveGallery(window.localStorage, removeFromGallery(items, open.id), GALLERY_KEY));
              setOpen(null);
              audioManager.whoosh();
            }}
            label="按住把這張拿掉"
            hint="按住拿掉"
            hintSide="left"
          >
            <Icon name="trash" size={26} />
          </HoldButton>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title="我的沙畫" onClose={onClose}>
      {now && (
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={now.data} alt="現在的沙畫" className="w-28 rounded-xl" />
          <div className="flex flex-col items-start gap-2">
            {state === "new" ? (
              <ToyButton tone="green" icon="save" onClick={save}>
                存起來
              </ToyButton>
            ) : (
              <p className="text-lg font-black">{state === "saved" ? "存好了！" : "放不下了，可以改用下載"}</p>
            )}
            <ToyButton icon="download" onClick={() => download(now.data)}>
              下載
            </ToyButton>
          </div>
        </div>
      )}
      {items.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-3">
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              aria-label="打開這張沙畫"
              onClick={() => {
                setOpen(it);
                audioManager.pop();
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.data} alt="" className="w-full rounded-xl" />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

type IconOf = { kind: "pen"; id: Pen } | { kind: "stamp"; id: StampId } | { kind: "prop"; id: PropId };

/** 工具的圖示：跟畫布上的長得一樣 */
function ZenIcon({ kind, id }: IconOf) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 80, 80);
    if (kind === "prop") {
      const s = id === "rock" ? 1.45 : 1.85;
      ctx.setTransform(s, 0, 0, s, 38, 38);
      drawProp(ctx, { id, x: 0, y: 0, turn: id === "leaf" ? -0.5 : 0 });
    } else if (kind === "stamp") {
      const { inside } = STAMPS.find((s) => s.id === id)!;
      ctx.fillStyle = "#B5793F";
      for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) if (inside((x - 40) / 40, (y - 40) / 40)) ctx.fillRect(x, y, 1, 1);
    } else if (id === "finger") {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#D9A861";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(8, 62);
      ctx.quadraticCurveTo(20, 42, 34, 58);
      ctx.stroke();
      for (const [w, c] of [[25, "#1E2F5C"], [19, "#FFD3B0"]] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(40, 52);
        ctx.lineTo(64, 14);
        ctx.stroke();
      }
    } else {
      const s = id === "stick" ? 1.3 : 1.15;
      ctx.setTransform(s, 0, 0, s, id === "stick" ? 20 : 40, id === "stick" ? 70 : 72);
      drawPen(ctx, id, 0, 0, 0, 1);
    }
  }, [kind, id]);
  return <canvas ref={ref} width={80} height={80} style={{ width: 40, height: 40 }} aria-hidden />;
}
