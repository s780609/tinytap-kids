"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GameCover from "@/components/ui/GameCover";
import HoldButton from "@/components/ui/HoldButton";
import HomeScene from "@/components/ui/HomeScene";
import ParentSettings from "@/components/ui/ParentSettings";
import VolumeSlider from "@/components/ui/VolumeSlider";
import { Icon } from "@/components/ui/icons";
import { RoundButton, Sheet } from "@/components/ui/kit";
import { useSettings } from "@/lib/settings/SettingsContext";
import { audioManager } from "@/lib/audio/AudioManager";
import { MODES, WHO, gamesOf, isGameMode, pickRandomGame, type GameMode } from "@/lib/menu/games";
import { buzz } from "@/lib/utils/haptics";

/** 記住上次看的模式，回到首頁時直接停在那一頁 */
const LAST_MODE_KEY = "tinytap-last-mode";
/** 上次玩的遊戲，「隨便玩」不會又挑到它 */
const LAST_GAME_KEY = "tinytap-last-game";

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 無痕模式等存不了就算了
  }
}

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function Card({ path, title, onClick }: { path: string | null; title: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="game-card">
      <GameCover path={path} className="block w-full flex-1 min-h-0" />
      <span className="game-card-title">{title}</span>
    </button>
  );
}

/**
 * 首頁與四個模式頁共用的遊戲選單：上面切換模式，下面直接列出遊戲，
 * 點一下就進遊戲；從遊戲返回只要一層就回到這裡。
 * mode 為 null 時是首頁：依家長設定或上次看的模式決定顯示哪一頁。
 */
export default function GameMenu({ mode }: { mode: GameMode | null }) {
  const router = useRouter();
  const { settings } = useSettings();
  const [homeMode, setHomeMode] = useState<GameMode>("sisters");
  const [open, setOpen] = useState<"volume" | "settings" | null>(null);
  const hasInited = useRef(false);

  const current = mode ?? homeMode;

  // 模式頁：記住這次看的模式
  useEffect(() => {
    if (mode) remember(LAST_MODE_KEY, mode);
  }, [mode]);

  // 首頁：家長設了預設模式就直接過去；沒設就停在上次看的模式
  useEffect(() => {
    if (mode || hasInited.current) return;
    hasInited.current = true;
    if (settings.defaultMode !== "ask") {
      router.replace(`/${settings.defaultMode}`);
      return;
    }
    const id = setTimeout(() => {
      const saved = recall(LAST_MODE_KEY);
      if (isGameMode(saved)) setHomeMode(saved);
    }, 0);
    return () => clearTimeout(id);
  }, [mode, settings.defaultMode, router]);

  const switchMode = (m: GameMode) => {
    if (m === current) return;
    audioManager.pop();
    buzz();
    // 換模式不留在上一頁的紀錄裡，返回鍵不會在模式之間跳來跳去
    router.replace(`/${m}`);
  };

  const openGame = (path: string) => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
    audioManager.preloadAll();
    audioManager.ding();
    buzz();
    remember(LAST_GAME_KEY, path);
    router.push(path);
  };

  return (
    <div className={`home relative isolate overflow-hidden ${current === "retro" ? "text-white" : ""}`}>
      <HomeScene mode={current} />

      <header className="home-bar flex items-center gap-3 px-3 pt-3">
        <RoundButton label="音量" icon={settings.volume === 0 ? "mute" : "volume"} onClick={() => setOpen("volume")} />
        <h1 className="flex-1 text-center leading-none whitespace-nowrap">
          <span className="block text-[2rem] font-black">TinyTap</span>
          <span className="home-sub mt-1 text-sm font-bold opacity-75">兒童樂園</span>
        </h1>
        <HoldButton onHold={() => setOpen("settings")} label="按住打開家長設定" hint="大人按住" hintSide="left">
          <Icon name="gear" size={28} />
        </HoldButton>
      </header>

      <nav className="home-tabs px-3 pt-3" aria-label="模式">
        <div className={`segmented max-w-2xl mx-auto ${current === "retro" ? "segmented-dark" : ""}`}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => switchMode(m.id)}
              aria-current={m.id === current ? "page" : undefined}
              className="segment mode-tab"
              data-on={m.id === current || undefined}
              data-mode={m.id}
            >
              <span className="text-xl">{m.label}</span>
              <span className="text-xs font-bold opacity-80">{m.age}</span>
            </button>
          ))}
        </div>
      </nav>

      <main className="home-games min-h-0 overflow-y-auto overscroll-contain px-3 py-3">
        <div key={current} data-mode={current} className="home-grid max-w-5xl mx-auto menu-fade">
          {current === "sisters"
            ? WHO.map((w) => {
                const list = gamesOf(current).filter((x) => x.who === w.id);
                return (
                  list.length > 0 && (
                    <section key={w.id} aria-label={w.label} className="home-who" data-who={w.id} style={{ "--n": list.length } as React.CSSProperties}>
                      <h2>{w.label}</h2>
                      <div>
                        {list.map((game) => (
                          <Card key={game.path} path={game.path} title={game.title} onClick={() => openGame(game.path)} />
                        ))}
                      </div>
                    </section>
                  )
                );
              })
            : gamesOf(current).map((game) => (
                <Card key={game.path} path={game.path} title={game.title} onClick={() => openGame(game.path)} />
              ))}
          {current === "toddler" && (
            <Card
              path={null}
              title="隨便玩"
              onClick={() => openGame(pickRandomGame(current, recall(LAST_GAME_KEY), Math.random()).path)}
            />
          )}
        </div>
      </main>

      {open === "volume" && (
        <Sheet title="音量" onClose={() => setOpen(null)}>
          <VolumeSlider />
        </Sheet>
      )}
      {open === "settings" && <ParentSettings onClose={() => setOpen(null)} />}
    </div>
  );
}
