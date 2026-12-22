"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useSettings } from "@/lib/settings/SettingsContext";
import type { AppSettings } from "@/lib/settings/storage";
import { Segmented, Sheet, ToyButton } from "@/components/ui/kit";
import VolumeSlider from "@/components/ui/VolumeSlider";
import { askInstall, installState, subscribeInstall } from "@/lib/utils/install";
import { buzz } from "@/lib/utils/haptics";

const MODE_OPTIONS: { value: AppSettings["defaultMode"]; label: string }[] = [
  { value: "ask", label: "上次玩的" },
  { value: "sisters", label: "姊妹" },
  { value: "baby", label: "寶寶" },
  { value: "toddler", label: "幼兒" },
  { value: "retro", label: "懷舊" },
];

const MINUTES = [10, 15, 20, 30].map((m) => ({ value: m, label: `${m} 分` }));

function Row({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex-1">
        <h3 className="font-black">{title}</h3>
        {note && <p className="text-sm opacity-70 text-pretty">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`shrink-0 w-16 h-10 rounded-full p-1 transition-colors ${on ? "bg-[#38B36A]" : "bg-ink/20"}`}
    >
      <span className={`block w-8 h-8 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : ""}`} />
    </button>
  );
}

export default function ParentSettings({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useSettings();
  const install = useSyncExternalStore(subscribeInstall, installState, () => "none" as const);

  return (
    <Sheet title="家長設定" onClose={onClose}>
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <Row title="音量" />
          <VolumeSlider />
        </section>

        <section className="flex flex-col gap-2">
          <Row title="打開時先看" note="固定停在某一區，就不會每次都要換" />
          <Segmented
            label="打開時先看"
            options={MODE_OPTIONS}
            value={settings.defaultMode}
            onChange={(defaultMode) => updateSettings({ defaultMode })}
          />
        </section>

        <section className="flex flex-col gap-2">
          <Row title="休息提醒" note="時間到會蓋住畫面，請小朋友休息">
            <Switch label="休息提醒" on={settings.timerEnabled} onChange={(timerEnabled) => updateSettings({ timerEnabled })} />
          </Row>
          {settings.timerEnabled && (
            <Segmented
              label="玩多久提醒"
              options={MINUTES}
              value={settings.timerMinutes}
              onChange={(timerMinutes) => updateSettings({ timerMinutes })}
            />
          )}
        </section>

        <Row title="手機震動" note="答對、撞到時輕輕震一下">
          <Switch
            label="手機震動"
            on={settings.haptics}
            onChange={(haptics) => {
              updateSettings({ haptics });
              if (haptics) setTimeout(() => buzz("success"), 50);
            }}
          />
        </Row>

        <Row title="釣魚：點點捲線輪" note="還不會畫圈的小小孩，連點輪子也能收線">
          <Switch
            label="釣魚：點點捲線輪"
            on={settings.fishingTapReel}
            onChange={(fishingTapReel) => updateSettings({ fishingTapReel })}
          />
        </Row>

        {install === "prompt" && (
          <Row title="安裝到手機" note="全螢幕、沒有網址列，沒網路也能玩">
            <ToyButton tone="blue" onClick={askInstall}>
              安裝
            </ToyButton>
          </Row>
        )}
        {install === "ios" && (
          <Row title="安裝到手機" note="在 Safari 按下方的分享鈕，選「加入主畫面」，就能全螢幕玩、沒網路也能玩" />
        )}
      </div>
    </Sheet>
  );
}
