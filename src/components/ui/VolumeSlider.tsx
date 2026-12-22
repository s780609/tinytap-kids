"use client";

import { useSettings } from "@/lib/settings/SettingsContext";
import { audioManager } from "@/lib/audio/AudioManager";
import { Icon } from "@/components/ui/icons";

/** 音量拉桿（首頁的音量卡與家長設定共用） */
export default function VolumeSlider() {
  const { settings, updateSettings } = useSettings();
  const pct = settings.volume * 100;

  const set = (v: number) => {
    updateSettings({ volume: v });
    audioManager.setVolume(v);
  };

  return (
    <div className="flex items-center gap-3">
      <Icon name={settings.volume === 0 ? "mute" : "volume"} size={28} />
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={settings.volume}
        aria-label="音量"
        onChange={(e) => set(parseFloat(e.target.value))}
        // 放開時響一聲，馬上知道多大聲
        onPointerUp={() => {
          audioManager.init();
          audioManager.setVolume(settings.volume);
          audioManager.pop();
        }}
        className="volume-range"
        style={{ background: `linear-gradient(to right, #FF8A3D ${pct}%, #E3E8F4 ${pct}%)` }}
      />
    </div>
  );
}
