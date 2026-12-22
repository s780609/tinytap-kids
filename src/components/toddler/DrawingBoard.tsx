"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { RoundButton } from "@/components/ui/kit";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import type { TraceTemplate } from "@/lib/templates/traceTemplates";
import { slotCount, visibleColors, type Placement } from "@/lib/drawing/paper";
import {
  GALLERY_MAX,
  GALLERY_THUMB_SIDE,
  addAndSave,
  fitWithin,
  loadGallery,
  removeFromGallery,
  saveGallery,
  type GalleryItem,
} from "@/lib/drawing/gallery";
import { type BrushKind, type Ink, type Pt } from "./drawing/brushes";
import { ColorSheet, MoreSheet, TemplateSheet } from "./drawing/DrawSheets";
import { Easel, type Paper, type Tool } from "./drawing/easel";
import GalleryPanel from "./drawing/GalleryPanel";
import { PAPERS, RAINBOW_CSS, SIZES, STAMPS, swatchName, SWATCHES } from "./drawing/palette";
import { BrushArt, BucketArt, CrayonArt, EraserArt, PictureArt, PlaneArt, RainbowDefs, StampArt } from "./drawing/toolArt";
import ToolTray from "./drawing/ToolTray";

type Panel = "brush" | "eraser" | "stamp" | "colors" | "templates" | "more" | "gallery" | null;

const COLOR_ORDER = SWATCHES.map((s) => s.ink);
/** 一枝蠟筆佔多寬、間隔多少（跟 globals.css 的 .crayon 一樣） */
const CRAYON = { item: 48, gap: 4 };
const FLY_MS = 1300;

/** 畫到一半離開遊戲再回來，紙還在桌上（重新整理才會不見） */
let kept: Paper | null = null;

export default function DrawingBoard() {
  const { settings } = useSettings();
  const deskRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const paintRef = useRef<HTMLCanvasElement>(null);
  const linesRef = useRef<HTMLCanvasElement>(null);
  const easelRef = useRef<Easel | null>(null);

  const [tool, setTool] = useState<Tool>("pen");
  /** 上次用的筆：從橡皮擦回來時拿同一枝 */
  const [brush, setBrush] = useState<BrushKind>("pen");
  const [ink, setInk] = useState<Ink>(COLOR_ORDER[0]);
  const [size, setSize] = useState(SIZES[1].px);
  const [stamp, setStamp] = useState(STAMPS[0].emoji);
  const [mirror, setMirror] = useState(false);
  const [paperColor, setPaperColor] = useState(PAPERS[0].color);
  const [template, setTemplate] = useState<TraceTemplate | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [crayons, setCrayons] = useState(6);
  const [place, setPlace] = useState<(Placement & { w: number; h: number }) | null>(null);
  const [history, setHistory] = useState({ undo: false, redo: false });
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  /** 存檔後跳出來的提示：存好了（附縮圖），或是存不下 */
  const [toast, setToast] = useState<{ thumb: string | null; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 換新紙時摺成紙飛機飛走的舊畫 */
  const [flying, setFlying] = useState<string | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const desk = deskRef.current;
    const rail = railRef.current;
    if (!desk || !rail || !paintRef.current || !linesRef.current) return;
    const show = (paper: Paper, p: Placement) => {
      setPlace({ ...p, w: paper.w, h: paper.h });
      setPaperColor(paper.color);
      setTemplate(paper.template);
    };
    const easel = new Easel(paintRef.current, linesRef.current, show, setHistory, kept, PAPERS[0].color);
    easelRef.current = easel;
    const measure = () => {
      easel.setView(desk.clientWidth, desk.clientHeight);
      setCrayons(slotCount(Math.max(rail.clientWidth, rail.clientHeight), CRAYON.item, CRAYON.gap));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(desk);
    ro.observe(rail);
    return () => {
      ro.disconnect();
      easel.dispose();
      kept = easel.current;
      easelRef.current = null;
    };
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  // ---------- 手指 ----------

  const paperPos = (e: { clientX: number; clientY: number }, el: HTMLElement): Pt => {
    const rect = el.getBoundingClientRect();
    const k = place?.k ?? 1;
    return { x: (e.clientX - rect.left) / k, y: (e.clientY - rect.top) / k };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    audioManager.init();
    if (panel) setPanel(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    const touched = easelRef.current?.down(e.pointerId, paperPos(e, e.currentTarget), {
      tool,
      ink,
      size,
      stamp,
      mirror,
    });
    if (!touched) return;
    if (tool === "fill") {
      audioManager.bubble();
      buzz();
    } else if (tool === "stamp") {
      audioManager.pop();
      buzz();
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // 一次事件裡可能合併了好幾個取樣點，全部用上線才會順
    const native = e.nativeEvent;
    const samples = typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
    const el = e.currentTarget;
    const points = (samples.length > 0 ? samples : [native]).map((ev) => paperPos(ev, el));
    if (easelRef.current?.move(e.pointerId, points)) audioManager.pop();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => easelRef.current?.up(e.pointerId);

  // ---------- 工具列 ----------

  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p));

  const chooseTool = (t: Tool, tray: Panel) => {
    audioManager.pop();
    setTool(t);
    // 已經拿著這個工具時再按一次：打開或收起托盤
    setPanel((cur) => (cur === tray ? null : tray));
  };

  const pickInk = (next: Ink) => {
    setInk(next);
    // 拿著橡皮擦或印章時選顏色，就是想畫畫了
    if (tool === "eraser" || tool === "stamp") setTool(brush);
    setPanel((cur) => (cur === "brush" ? cur : null));
    buzz();
    audioManager.pop();
    audioManager.speak(swatchName(next));
  };

  // ---------- 復原、換紙、存檔 ----------

  const step = (dir: "undo" | "redo") => {
    if (!easelRef.current?.[dir]()) return;
    setPanel(null);
    audioManager.ding();
  };

  const newPaper = () => {
    setPanel(null);
    const easel = easelRef.current;
    if (!easel) return;
    if (easel.current?.drawn) {
      const { w, h } = easel.current;
      const s = fitWithin(w, h, 480);
      setFlying(easel.compose(s.w, s.h)?.toDataURL("image/jpeg", 0.7) ?? null);
      setTimeout(() => setFlying(null), FLY_MS);
    }
    easel.newPaper();
    audioManager.whoosh();
  };

  const showToast = (thumb: string | null, text: string, ms: number) => {
    setToast({ thumb, text });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  };

  const handleSave = () => {
    const paper = easelRef.current?.current;
    if (!paper) return;
    const s = fitWithin(paper.snap.width, paper.snap.height, GALLERY_THUMB_SIDE);
    const data = easelRef.current?.compose(s.w, s.h)?.toDataURL("image/jpeg", 0.82);
    if (!data) return;
    const item: GalleryItem = {
      id: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      at: Date.now(),
      w: s.w,
      h: s.h,
      data,
    };
    const result = addAndSave(window.localStorage, loadGallery(window.localStorage), item, GALLERY_MAX);
    setGallery(result.items);
    setPanel(null);
    if (result.saved) {
      showToast(data, "存好了！", 1800);
      audioManager.success();
      buzz("success");
    } else {
      showToast(null, "放不下了，可以改用下載", 2600);
      audioManager.pop();
    }
  };

  const openGallery = () => {
    setGallery(loadGallery(window.localStorage));
    setPanel("gallery");
    audioManager.ding();
  };

  const handleGalleryDelete = (id: string) => {
    setGallery(saveGallery(window.localStorage, removeFromGallery(loadGallery(window.localStorage), id)));
    audioManager.whoosh();
  };

  const download = (href: string, ext: string) => {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, "0");
    const a = document.createElement("a");
    a.href = href;
    a.download = `畫畫-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  /** 下載現在這張畫（原尺寸 PNG） */
  const downloadCurrent = () => {
    easelRef.current?.compose()?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      download(url, "png");
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, "image/png");
    audioManager.ding();
  };

  /** 把存起來的畫拿出來繼續畫；原本在畫的按復原拿得回來 */
  const handleGalleryLoad = (item: GalleryItem) => {
    const img = new Image();
    img.onload = () => easelRef.current?.newPaper(img);
    img.src = item.data;
    setPanel(null);
    audioManager.chime();
  };

  const isBrush = tool === "pen" || tool === "crayon" || tool === "spray" || tool === "bubble";

  const toolButton = (label: string, on: boolean, art: ReactNode, onClick: () => void) => (
    <button type="button" aria-label={label} title={label} aria-pressed={on} className="draw-tool" onClick={onClick}>
      {art}
    </button>
  );

  return (
    <>
      <div className="draw">
        <RainbowDefs />
        <div ref={deskRef} className="relative min-w-0 min-h-0 overflow-hidden">
          <div
            className="draw-paper"
            style={
              {
                left: place?.x ?? 0,
                top: place?.y ?? 0,
                width: place ? place.w * place.k : "100%",
                height: place ? place.h * place.k : "100%",
                backgroundColor: paperColor,
              } as CSSProperties
            }
          >
            <canvas
              ref={paintRef}
              className="absolute inset-0 w-full h-full cursor-crosshair"
              style={{ touchAction: "none" }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onContextMenu={(e) => e.preventDefault()}
            />
            <canvas ref={linesRef} className="absolute inset-0 w-full h-full pointer-events-none" />
            {/* 對稱畫的中線 */}
            {mirror && (
              <div className="absolute inset-y-0 left-1/2 border-l-3 border-dashed border-[#3D8BFD]/40 pointer-events-none" />
            )}
          </div>

          {flying && (
            <div className="absolute inset-0 pointer-events-none" aria-hidden>
              <div className="draw-fly">
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化 */}
                <img src={flying} alt="" className="draw-fly-page" />
                <span className="draw-fly-plane">
                  <PlaneArt />
                </span>
              </div>
            </div>
          )}

          {toast && (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
              <div className="rounded-3xl bg-paper p-3 flex flex-col items-center gap-2 animate-bounce-in shadow-[0_24px_60px_-12px_rgb(16_20_60/0.5)]">
                {toast.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化
                  <img src={toast.thumb} alt="" className="max-w-48 max-h-44 rounded-2xl ring-1 ring-ink/15" />
                )}
                <div className="px-3 pb-1 text-xl font-black">{toast.text}</div>
              </div>
            </div>
          )}
        </div>

        <div className="draw-corner">
          {history.redo && <RoundButton label="重做" icon="redo" onClick={() => step("redo")} />}
          <RoundButton label="復原" icon="undo" disabled={!history.undo} onClick={() => step("undo")} />
          <RoundButton label="存檔、換紙和其他" icon="menu" onClick={() => setPanel("more")} />
        </div>

        <div className="draw-bar">
          {(panel === "brush" || panel === "eraser" || panel === "stamp") && (
            <ToolTray
              tool={panel}
              ink={{ kind: brush, color: ink }}
              size={size}
              stamp={stamp}
              onBrush={(kind) => {
                setBrush(kind);
                setTool(kind);
                audioManager.pop();
              }}
              onSize={(px) => {
                setSize(px);
                audioManager.pop();
              }}
              onStamp={(emoji) => {
                setStamp(emoji);
                audioManager.pop();
              }}
            />
          )}

          <div className="draw-crayons">
            <div ref={railRef} className="draw-rail" role="radiogroup" aria-label="顏色">
              {visibleColors(COLOR_ORDER, crayons, ink).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={ink === c}
                  aria-label={swatchName(c)}
                  className="crayon"
                  onClick={() => pickInk(c)}
                >
                  <CrayonArt ink={c} />
                </button>
              ))}
            </div>
            <button type="button" aria-label="更多顏色" className="draw-more-colors" onClick={() => setPanel("colors")}>
              <span style={{ background: RAINBOW_CSS }} />
            </button>
          </div>

          <div className="draw-tools">
            {toolButton("畫筆", isBrush, <BrushArt ink={ink} />, () => chooseTool(brush, "brush"))}
            {toolButton("倒顏色", tool === "fill", <BucketArt ink={ink} />, () => {
              setTool("fill");
              setPanel(null);
              audioManager.pop();
            })}
            {toolButton("印章", tool === "stamp", tool === "stamp" ? <span className="text-3xl leading-none">{stamp}</span> : <StampArt />, () =>
              chooseTool("stamp", "stamp")
            )}
            {toolButton("橡皮擦", tool === "eraser", <EraserArt />, () => chooseTool("eraser", "eraser"))}
            {toolButton("塗顏色和描線的圖", panel === "templates" || template !== null, <PictureArt />, () => toggle("templates"))}
          </div>
        </div>

      </div>

        {/* 紙卡放在外面一層，才蓋得過左上角的返回鍵 */}
        {panel === "colors" && <ColorSheet ink={ink} onPick={pickInk} onClose={() => setPanel(null)} />}
        {panel === "templates" && (
          <TemplateSheet
            current={template}
            onPick={(t) => {
              setTemplate(t);
              easelRef.current?.setTemplate(t);
              setPanel(null);
              audioManager.ding();
            }}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "more" && (
          <MoreSheet
            paper={paperColor}
            mirror={mirror}
            onSave={handleSave}
            onGallery={openGallery}
            onDownload={downloadCurrent}
            onPaper={(c) => {
              setPaperColor(c);
              easelRef.current?.setColor(c);
              audioManager.pop();
            }}
            onMirror={() => {
              setMirror(!mirror);
              audioManager.ding();
            }}
            onNewPaper={newPaper}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "gallery" && (
          <GalleryPanel
            items={gallery}
            onClose={() => setPanel(null)}
            onLoad={handleGalleryLoad}
            onDelete={handleGalleryDelete}
            onDownload={(item) => download(item.data, "jpg")}
          />
        )}
    </>
  );
}
