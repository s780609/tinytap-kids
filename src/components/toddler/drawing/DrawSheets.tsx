"use client";

import { useEffect, useRef } from "react";
import { Sheet, ToyButton } from "@/components/ui/kit";
import { TRACE_TEMPLATES, type TraceTemplate } from "@/lib/templates/traceTemplates";
import { COLORING_TEMPLATES } from "@/lib/templates/coloringTemplates";
import { drawTemplate, RAINBOW, type Ink } from "./brushes";
import { PAPERS, RAINBOW_CSS, SWATCHES } from "./palette";
import { MirrorArt, NewPaperArt } from "./toolArt";

/** 大色盤 */
export function ColorSheet({ ink, onPick, onClose }: { ink: Ink; onPick: (ink: Ink) => void; onClose: () => void }) {
  return (
    <Sheet title="挑一個顏色" onClose={onClose} wide>
      <div className="draw-swatches grid grid-cols-5 min-[400px]:grid-cols-6 sm:grid-cols-8 gap-2.5 py-1.5 px-1" role="radiogroup" aria-label="顏色">
        {SWATCHES.map((s) => (
          <button
            key={s.ink}
            type="button"
            role="radio"
            aria-checked={ink === s.ink}
            aria-label={s.name}
            className="draw-swatch"
            style={{ background: s.ink === RAINBOW ? RAINBOW_CSS : s.ink }}
            onClick={() => onPick(s.ink)}
          />
        ))}
      </div>
    </Sheet>
  );
}

const THUMB = 96;

function TemplateThumb({ template }: { template: TraceTemplate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, THUMB * 2, THUMB * 2);
    drawTemplate(ctx, template, THUMB * 2, THUMB * 2, 1.4, "light");
  }, [template]);
  return <canvas ref={ref} width={THUMB * 2} height={THUMB * 2} className="w-full aspect-square" />;
}

/** 選一張圖來塗，或照著虛線描 */
export function TemplateSheet({
  current,
  onPick,
  onClose,
}: {
  current: TraceTemplate | null;
  onPick: (t: TraceTemplate | null) => void;
  onClose: () => void;
}) {
  const group = (title: string, list: TraceTemplate[]) => (
    <section>
      <h3 className="text-lg font-black mb-2">{title}</h3>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {list.map((t) => (
          <button
            key={t.name}
            type="button"
            aria-pressed={current?.name === t.name}
            className="draw-option flex-col p-1.5"
            onClick={() => onPick(t)}
          >
            <TemplateThumb template={t} />
            <span className="text-sm font-black">{t.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <Sheet title="挑一張圖" onClose={onClose} wide>
      <div className="flex flex-col gap-4 pb-1">
        {current && (
          <ToyButton icon="close" onClick={() => onPick(null)}>
            把圖拿掉，自己畫
          </ToyButton>
        )}
        {group("塗顏色", COLORING_TEMPLATES)}
        {group("照著虛線描", TRACE_TEMPLATES)}
      </div>
    </Sheet>
  );
}

/** 不常用的都收在這裡：存檔、紙的顏色、對稱、換新紙 */
export function MoreSheet({
  paper,
  mirror,
  onSave,
  onGallery,
  onDownload,
  onPaper,
  onMirror,
  onNewPaper,
  onClose,
}: {
  paper: string;
  mirror: boolean;
  onSave: () => void;
  onGallery: () => void;
  onDownload: () => void;
  onPaper: (color: string) => void;
  onMirror: () => void;
  onNewPaper: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="我的畫紙" onClose={onClose} wide>
      <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4 items-start pb-1">
        <div className="grid grid-cols-2 gap-2.5">
          <ToyButton tone="green" icon="save" onClick={onSave}>
            存起來
          </ToyButton>
          <ToyButton tone="blue" icon="image" onClick={onGallery}>
            看我的畫
          </ToyButton>
          <ToyButton className="!px-2" onClick={onNewPaper}>
            <NewPaperArt size={28} />
            換一張新紙
          </ToyButton>
          <ToyButton className="!px-2" icon="download" onClick={onDownload}>
            下載圖片
          </ToyButton>
        </div>
        <section className="sm:row-span-2">
          <h3 className="text-lg font-black mb-2">紙的顏色</h3>
          <div className="grid grid-cols-6 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="紙的顏色">
            {PAPERS.map((p) => (
              <button
                key={p.color}
                type="button"
                role="radio"
                aria-checked={paper === p.color}
                aria-label={p.name}
                className="draw-swatch !aspect-auto h-14 !rounded-xl"
                style={{ background: p.color }}
                onClick={() => onPaper(p.color)}
              />
            ))}
          </div>
        </section>
        <button
          type="button"
          role="switch"
          aria-checked={mirror}
          className="draw-option w-full gap-3 px-3 h-16 !justify-start"
          onClick={onMirror}
        >
          <MirrorArt size={42} />
          <span className="flex-1 text-left font-black text-lg">左右一起畫</span>
          <span className="draw-switch" data-on={mirror || undefined} />
        </button>
      </div>
    </Sheet>
  );
}
