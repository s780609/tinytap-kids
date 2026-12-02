"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import {
  HIDERS,
  SPOTS,
  SPOT_COUNT,
  THEMES,
  foundAll,
  initialHiders,
  nextTheme,
  occupantHiders,
  pickOccupant,
  pickPeek,
  pickThemeSpots,
  type Occupant,
  type ThemeId,
} from "@/lib/peekaboo/peekaboo";
import { OccupantArt, callOccupant } from "./HiderArt";
import { CLOSE_MS, Cover, PEEK, SPOT_BACKGROUNDS } from "./PeekabooCovers";
import ParticleCanvas from "./ParticleCanvas";
import { babySfx } from "./babySfx";

/** 動物露臉多久後再躲回去 */
const SHOW_MS = 2600;
/** 沒人碰多久，就有一隻動物偷偷探頭 */
const IDLE_MS = 2800;
/** 探頭多久 */
const PEEK_MS = 1100;
/** 四個都找到之後，等多久開派對 */
const PARTY_DELAY_MS = 700;
/** 派對（全部跳出來）多久 */
const PARTY_MS = 3600;

type Phase = "closed" | "peek" | "open";

interface Cell {
  /** 這一格是哪種藏身處（SPOTS 的編號） */
  spot: number;
  occupant: Occupant;
  phase: Phase;
  /** 動物有沒有畫出來：關好之後才不畫，伺服器端一開始也不畫，避免亂數造成 hydration 不一致 */
  shown: boolean;
  /** 每次點開或再點一下就 +1，讓動物重新播放跳出動畫 */
  pops: number;
  /** 這一輪找過了沒（四個都找過就開派對、換場景） */
  found: boolean;
}

const plain = (hider: number): Occupant => ({
  hider,
  surprise: "none",
  friend: -1,
  hat: -1,
});

// 一開始固定房間的前 4 種（伺服器端畫的跟瀏覽器一樣），載入後再隨機換
const FIRST_CELLS: Cell[] = initialHiders(SPOT_COUNT).map((hider, i) => ({
  spot: SPOTS.findIndex((s) => s.kind === THEMES[0].spots[i]),
  occupant: plain(hider),
  phase: "closed",
  shown: false,
  pops: 0,
  found: false,
}));

const OPEN_AMOUNT: Record<Phase, number> = { closed: 0, peek: PEEK, open: 1 };

/** 每個場景的背景 */
function Backdrop({ theme }: { theme: ThemeId }) {
  if (theme === "room") {
    return (
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        <div
          className="absolute inset-0"
          style={{
            background: "repeating-linear-gradient(90deg, #FFF3E0 0 28px, #FFE9CC 28px 56px)",
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[22%]"
          style={{
            background: "repeating-linear-gradient(90deg, #BCAAA4 0 70px, #A1887F 70px 74px), #BCAAA4",
          }}
        />
      </div>
    );
  }
  if (theme === "garden") {
    return (
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        <div className="absolute inset-0 bg-gradient-to-b from-[#B3E5FC] to-[#E1F5FE]" />
        <div className="absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-b from-[#AED581] to-[#8BC34A]" />
        <span className="absolute -right-5 -top-5 w-20 h-20 rounded-full bg-[#FFE082] shadow-[0_0_30px_#FFE082]" />
        {["8%", "30%", "56%", "82%"].map((left, i) => (
          <span
            key={left}
            className="absolute bottom-3 w-4 h-4 rounded-full"
            style={{
              left,
              background: ["#F06292", "#FFEB3B", "#BA68C8", "#FF8A65"][i],
              boxShadow: "0 0 0 4px #fff8",
            }}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden>
      <div className="absolute inset-0 bg-gradient-to-b from-[#81D4FA] to-[#E1F5FE]" />
      <div className="absolute inset-x-0 top-[34%] h-[16%] bg-gradient-to-b from-[#4FC3F7] to-[#29B6F6]" />
      <div className="absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-b from-[#FFE0B2] to-[#FFCC80]" />
      <span className="absolute -right-5 -top-5 w-20 h-20 rounded-full bg-[#FFF176] shadow-[0_0_30px_#FFF176]" />
    </div>
  );
}

export default function PeekabooGame() {
  const { settings } = useSettings();
  const [theme, setTheme] = useState(0);
  const [cells, setCells] = useState<Cell[]>(FIRST_CELLS);
  const [party, setParty] = useState(false);
  /** 切回前景時讓偷看重新排程 */
  const [wake, setWake] = useState(0);
  /** 最新的格子狀態（計時器和連續觸控都從這裡讀，不會拿到舊的） */
  const cellsRef = useRef<Cell[]>(FIRST_CELLS);
  const themeRef = useRef(0);
  const partyRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 每個藏身處最後一次動作的編號：連點時只有最後那次的計時器算數 */
  const tokensRef = useRef<number[]>(Array.from({ length: SPOT_COUNT }, () => 0));
  /** 距離上次驚喜過了幾隻 */
  const sinceSurpriseRef = useRef(1);
  const lastPeekRef = useRef(-1);
  const plinkRef = useRef(0);
  const cellEls = useRef<(HTMLButtonElement | null)[]>([]);
  const engineRef = useRef<ParticleEngine | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const commit = (next: Cell[]) => {
    cellsRef.current = next;
    setCells(next);
  };
  const patch = (i: number, p: Partial<Cell>) => commit(cellsRef.current.map((c, j) => (j === i ? { ...c, ...p } : c)));

  const later = (ms: number, fn: () => void) => {
    timersRef.current.push(setTimeout(fn, ms));
  };

  /** 挑下一個躲起來的動物（不跟其他格子現在的動物重複） */
  const nextOccupant = (exclude: number[]): Occupant => {
    const o = pickOccupant(exclude, sinceSurpriseRef.current);
    sinceSurpriseRef.current = o.surprise === "none" ? sinceSurpriseRef.current + 1 : 0;
    return o;
  };

  /** 換到某個場景：全部關起來、換新的藏身處和動物 */
  const newRound = (t: number) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    tokensRef.current = tokensRef.current.map((x) => x + 1);
    lastPeekRef.current = -1;
    const spots = pickThemeSpots(t, SPOT_COUNT);
    const taken: number[] = [];
    const next = spots.map((spot): Cell => {
      const occupant = nextOccupant(taken);
      taken.push(...occupantHiders(occupant));
      return {
        spot,
        occupant,
        phase: "closed",
        shown: false,
        pops: 0,
        found: false,
      };
    });
    themeRef.current = t;
    partyRef.current = false;
    setParty(false);
    setTheme(t);
    commit(next);
  };

  useEffect(() => {
    HIDERS.forEach((h) => h.sound && audioManager.preload(h.sound));
    const timers = timersRef;
    // 載入後隨機挑這次的藏身處（伺服器端先畫固定的，避免 hydration 不一致）
    const id = setTimeout(() => newRound(0), 0);
    const onVisible = () => {
      if (!document.hidden) setWake((w) => w + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(id);
      timers.current.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // newRound 只用到 ref 與 setState，掛載時跑一次就好
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wiggle = (i: number, deg: number) => {
    cellEls.current[i]?.animate(
      [
        { transform: "rotate(0)" },
        { transform: `rotate(${-deg}deg)` },
        { transform: `rotate(${deg}deg)` },
        { transform: `rotate(${-deg / 2}deg)` },
        { transform: "rotate(0)" },
      ],
      { duration: 420, easing: "ease-out" }
    );
  };

  const center = (i: number) => {
    const r = cellEls.current[i]?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  };

  // 一陣子沒人碰，就讓一隻動物偷偷探頭（先挑還沒找到的）
  useEffect(() => {
    if (party) return;
    const id = setTimeout(() => {
      if (document.hidden) return;
      const now = cellsRef.current;
      const i = pickPeek(
        now.map((c) => c.phase === "closed" && !c.shown),
        now.map((c) => c.found),
        lastPeekRef.current
      );
      if (i < 0) return;
      lastPeekRef.current = i;
      const token = ++tokensRef.current[i];
      babySfx.peep();
      wiggle(i, 3);
      patch(i, { phase: "peek", shown: true });
      later(PEEK_MS, () => {
        if (tokensRef.current[i] !== token) return;
        patch(i, { phase: "closed" });
        later(CLOSE_MS, () => {
          if (tokensRef.current[i] === token) patch(i, { shown: false });
        });
      });
    }, IDLE_MS);
    return () => clearTimeout(id);
    // patch、later 只用到 ref；cells 一變就重新計時
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells, party, wake]);

  /** 四個都找到了：全部跳出來開派對，然後換下一個場景 */
  const startParty = () => {
    partyRef.current = true;
    tokensRef.current = tokensRef.current.map((x) => x + 1);
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    const next = nextTheme(themeRef.current);
    later(PARTY_DELAY_MS, () => {
      setParty(true);
      babySfx.fanfare();
      commit(
        cellsRef.current.map((c) => ({
          ...c,
          phase: "open",
          shown: true,
          pops: c.pops + 1,
        }))
      );
      cellsRef.current.forEach((_, i) => {
        const p = center(i);
        if (p) engineRef.current?.confetti(p.x, p.y, 18);
      });
    });
    later(PARTY_DELAY_MS + PARTY_MS, () => {
      audioManager.whoosh();
      commit(cellsRef.current.map((c) => ({ ...c, phase: "closed" })));
    });
    later(PARTY_DELAY_MS + PARTY_MS + CLOSE_MS, () => newRound(next));
  };

  const tapSpot = (i: number) => {
    const c = cellsRef.current[i];
    callOccupant(c.occupant);
    if (partyRef.current) {
      // 派對中：再叫一次、再跳一下
      babySfx.boing();
      patch(i, { pops: c.pops + 1 });
      return;
    }
    const token = ++tokensRef.current[i];
    if (c.phase === "open") {
      patch(i, { pops: c.pops + 1 });
    } else {
      babySfx.boing();
      const p = center(i);
      if (p) engineRef.current?.sparkle(p.x, p.y, c.occupant.surprise === "none" ? 8 : 16);
      if (c.occupant.surprise !== "none") babySfx.twinkle();
      patch(i, { phase: "open", shown: true, pops: c.pops + 1, found: true });
      if (foundAll(cellsRef.current.map((x) => x.found))) {
        startParty();
        return;
      }
    }
    later(SHOW_MS, () => {
      if (tokensRef.current[i] !== token) return;
      patch(i, { phase: "closed" });
      later(CLOSE_MS, () => {
        if (tokensRef.current[i] !== token) return;
        // 換一隻：不要跟自己或其他藏身處現在的動物一樣
        const exclude = cellsRef.current.flatMap((x) => occupantHiders(x.occupant));
        patch(i, { shown: false, occupant: nextOccupant(exclude) });
      });
    });
  };

  /** 拍到空白的地方：叮一聲、冒小星星 */
  const tapBackground = (e: React.PointerEvent) => {
    babySfx.plink(plinkRef.current++);
    engineRef.current?.sparkle(e.clientX, e.clientY, 6);
  };

  const themeId = THEMES[theme].id;

  return (
    <div
      className="fixed inset-0 flex flex-col select-none overflow-hidden"
      style={{ touchAction: "none" }}
      onPointerDown={tapBackground}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Backdrop theme={themeId} />
      <ParticleCanvas engineRef={engineRef} />

      <div className="relative pt-5 landscape:pt-3 pl-20 pr-4 flex items-center justify-center gap-3">
        <h1 className="text-3xl font-black text-[#43A047] text-center animate-bounce-in drop-shadow-[0_2px_0_#fff]">
          👀 躲貓貓
        </h1>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            audioManager.whoosh();
            newRound(nextTheme(themeRef.current));
          }}
          className="px-4 py-2 rounded-full bg-white/85 text-base font-black text-[#43A047] shadow active:scale-95 transition-transform"
        >
          🔄 換地方
        </button>
      </div>

      <div className="relative flex-1 min-h-0 grid grid-cols-2 grid-rows-2 landscape:grid-cols-4 landscape:grid-rows-1 gap-3 p-3 pt-4 landscape:pt-3">
        {cells.map((c, i) => {
          const spot = SPOTS[c.spot];
          return (
            <button
              key={`${i}-${theme}-${spot.kind}`}
              ref={(el) => {
                cellEls.current[i] = el;
              }}
              type="button"
              aria-label={`打開${spot.label}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                tapSpot(i);
              }}
              className="relative rounded-3xl shadow-lg overflow-hidden border-4 border-white/70 animate-bounce-in"
              style={{
                background: SPOT_BACKGROUNDS[spot.kind],
                containerType: "size",
              }}
            >
              {c.shown && (
                <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span
                    className={party ? "animate-bounce" : undefined}
                    style={{
                      width: "min(80cqw, 68cqh)",
                      aspectRatio: "1",
                      marginTop: "10cqh",
                    }}
                  >
                    <span
                      key={c.pops}
                      className={`block w-full h-full ${c.phase === "open" ? "animate-bounce-in" : ""}`}
                    >
                      <OccupantArt occupant={c.occupant} />
                    </span>
                  </span>
                  {c.phase === "open" && (
                    <span
                      key={`wow-${c.pops}`}
                      className="absolute top-[5%] px-3 py-0.5 rounded-full bg-white text-xl font-black text-[#FF7043] shadow animate-bounce-in"
                    >
                      哇！
                    </span>
                  )}
                </span>
              )}
              <Cover kind={spot.kind} open={OPEN_AMOUNT[c.phase]} />
              {c.found && (
                <span
                  className="absolute left-2 top-2 text-2xl leading-none animate-bounce-in pointer-events-none"
                  aria-hidden
                >
                  ⭐
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
