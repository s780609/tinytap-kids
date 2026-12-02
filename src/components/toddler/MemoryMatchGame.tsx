"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { MEMORY_DIFFICULTIES, bestGrid, pairsFor, type MemoryDifficulty } from "@/lib/memory/deck";
import {
  MEMORY_MODES,
  canFlip,
  dealCards,
  flipCard,
  isComplete,
  isPending,
  matchedPairs,
  newGame,
  parseProgress,
  pendingIsMatch,
  progressKey,
  recordResult,
  resolvePair,
  starsFor,
  totalPairs,
  winnerOf,
  type MemoryGame,
  type MemoryMode,
  type MemoryProgress,
} from "@/lib/memory/game";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import ParticleCanvas from "@/components/baby/ParticleCanvas";
import { MEMORY_LEVELS, type MemoryItem } from "@/components/toddler/memory/memoryLevels";

/** 記住上次選的難度、玩法、人數（只是方便，讀不到就用預設） */
const DIFFICULTY_KEY = "tinytap-memory-difficulty";
const MODE_KEY = "tinytap-memory-mode";
const PLAYERS_KEY = "tinytap-memory-players";
/** 每一關拿過幾顆星、最少翻幾次 */
const PROGRESS_KEY = "tinytap-memory-progress";
/** 牌與牌的間距（px） */
const GAP = 8;
/** 配對成功後多久把牌收成「配好了」；全部配完後多久跳出結果 */
const MATCH_MS = 400;
const FINISH_MS = 900;
/** 連續配對的提示停留多久 */
const STREAK_BADGE_MS = 1400;

/** 兩個人玩的兩隊 */
const TEAMS = [
  { name: "小熊", emoji: "🐻", color: "#FF7043" },
  { name: "小兔", emoji: "🐰", color: "#7E57C2" },
];

/** 連續配對的音階：連得越多、爬得越高 */
const STREAK_NOTES = [659.25, 783.99, 987.77, 1174.66, 1318.51];

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 無痕模式等存不了就算了
  }
}

function Stars({ count, size }: { count: number; size: number }) {
  return (
    <span className="inline-flex" style={{ fontSize: size, lineHeight: 1 }} aria-label={`${count} 顆星`}>
      {[1, 2, 3].map((i) => (
        <span key={i} style={i <= count ? undefined : { filter: "grayscale(1)", opacity: 0.3 }}>
          ⭐
        </span>
      ))}
    </span>
  );
}

interface CardProps {
  id: number;
  item: MemoryItem;
  shadow: boolean;
  up: boolean;
  matched: boolean;
  /** 兩個人玩時，配到的那一隊的顏色 */
  ring: string | null;
  size: number;
  iconSize: number;
  color: string;
}

/** 一張牌：正反兩面疊在一起，翻牌是整張繞直軸轉半圈。只有自己的狀態變了才重畫 */
const Card = memo(function Card({ id, item, shadow, up, matched, ring, size, iconSize, color }: CardProps) {
  const face: React.CSSProperties = { backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" };
  return (
    <div
      data-card={id}
      role="button"
      aria-label={up ? item.name : "還沒翻開的牌"}
      className="animate-bounce-in select-none"
      style={{
        width: size,
        height: size,
        perspective: size * 4,
        cursor: matched ? "default" : "pointer",
        animationDelay: `${id * 25}ms`,
        animationFillMode: "backwards",
      }}
    >
      <div
        className="relative w-full h-full"
        style={{
          transformStyle: "preserve-3d",
          transition: "transform 0.34s cubic-bezier(0.3, 1.35, 0.6, 1)",
          transform: `${up ? "rotateY(180deg)" : ""} scale(${matched ? 0.94 : 1})`,
        }}
      >
        <div
          className="absolute inset-0 rounded-2xl shadow-lg flex items-center justify-center"
          style={{ ...face, backgroundColor: color, boxShadow: "inset 0 0 0 4px rgba(255,255,255,0.35), 0 6px 10px rgba(0,0,0,0.15)" }}
        >
          <span style={{ fontSize: size * 0.36 }}>❓</span>
        </div>
        <div
          className="absolute inset-0 rounded-2xl shadow-md flex items-center justify-center overflow-hidden"
          style={{
            ...face,
            transform: "rotateY(180deg)",
            // 配好的牌淡一點；透明度要放在這一面，放在翻轉的那層會把立體壓平，反而露出背面
            opacity: matched && !ring ? 0.75 : 1,
            transition: "opacity 0.3s",
            backgroundColor: shadow ? "#E3E8F4" : "white",
            boxShadow: ring ? `inset 0 0 0 ${Math.max(4, Math.round(size * 0.06))}px ${ring}` : undefined,
          }}
        >
          {shadow ? item.renderShadow(iconSize) : item.render(iconSize)}
        </div>
      </div>
    </div>
  );
});

interface Result {
  stars: number;
  tries: number;
  bestStreak: number;
  /** 這次是不是翻牌次數的新紀錄 */
  newBest: boolean;
  scores: number[];
}

export default function MemoryMatchGame() {
  const { settings } = useSettings();
  /** null = 選關卡 */
  const [levelIdx, setLevelIdx] = useState<number | null>(null);
  const [game, setGame] = useState<MemoryGame | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [difficulty, setDifficulty] = useState<MemoryDifficulty>("easy");
  const [mode, setMode] = useState<MemoryMode>("same");
  const [players, setPlayers] = useState<1 | 2>(1);
  const [progress, setProgress] = useState<MemoryProgress>({});
  /** 連續配對的提示（n 對），key 用來重播動畫 */
  const [streakBadge, setStreakBadge] = useState<{ n: number; key: number } | null>(null);
  /** 牌桌可用的空間，用來決定排幾欄、每張多大 */
  const [area, setArea] = useState({ w: 0, h: 0 });
  /** 每次發牌加一，牌才會重新跑發牌動畫 */
  const [dealId, setDealId] = useState(0);

  const gameRef = useRef<MemoryGame | null>(null);
  const progressRef = useRef<MemoryProgress>({});
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastTapRef = useRef({ x: 0, y: 0 });
  const busRef = useRef<GainNode | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  const diff = MEMORY_DIFFICULTIES.find((d) => d.id === difficulty)!;
  const level = levelIdx === null ? null : MEMORY_LEVELS[levelIdx];
  const itemsById = useMemo(() => new Map(level?.items.map((it) => [it.id, it]) ?? []), [level]);

  const commit = (g: MemoryGame | null) => {
    gameRef.current = g;
    setGame(g);
  };

  const clearTimers = () => {
    if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current);
    pendingTimerRef.current = null;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  const startLevel = (i: number) => {
    clearTimers();
    const lv = MEMORY_LEVELS[i];
    const cards = dealCards(
      lv.items.map((it) => it.id),
      pairsFor(lv.items.length, diff),
      mode
    );
    setLevelIdx(i);
    setDealId((n) => n + 1);
    setResult(null);
    setStreakBadge(null);
    commit(newGame(cards, players));
  };

  const toMenu = () => {
    clearTimers();
    audioManager.pop();
    setLevelIdx(null);
    setResult(null);
    setStreakBadge(null);
    commit(null);
  };

  const chooseDifficulty = (d: MemoryDifficulty) => {
    audioManager.pop();
    setDifficulty(d);
    save(DIFFICULTY_KEY, d);
  };

  const chooseMode = (m: MemoryMode) => {
    audioManager.pop();
    setMode(m);
    save(MODE_KEY, m);
  };

  const choosePlayers = (n: 1 | 2) => {
    audioManager.pop();
    setPlayers(n);
    save(PLAYERS_KEY, String(n));
  };

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const d = localStorage.getItem(DIFFICULTY_KEY);
        if (MEMORY_DIFFICULTIES.some((x) => x.id === d)) setDifficulty(d as MemoryDifficulty);
        const m = localStorage.getItem(MODE_KEY);
        if (MEMORY_MODES.some((x) => x.id === m)) setMode(m as MemoryMode);
        if (localStorage.getItem(PLAYERS_KEY) === "2") setPlayers(2);
        const p = parseProgress(localStorage.getItem(PROGRESS_KEY));
        progressRef.current = p;
        setProgress(p);
      } catch {
        // 讀不到就用預設
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  // 離開時把還沒跑的計時器和連續配對的音效收掉
  useEffect(
    () => () => {
      if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current);
      timersRef.current.forEach(clearTimeout);
      busRef.current?.disconnect();
      busRef.current = null;
    },
    []
  );

  // 量牌桌的大小：轉橫轉直、換關卡時重新排
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [levelIdx]);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  /** 連續配對：一串往上爬的音，連越多越長 */
  const playStreak = (n: number) => {
    busRef.current ??= audioManager.createMusicBus();
    const ctx = audioManager.context;
    const bus = busRef.current;
    if (!ctx || !bus) return;
    const t0 = ctx.currentTime + 0.18;
    for (let i = 0; i < Math.min(n, STREAK_NOTES.length); i++) {
      audioManager.scheduleNote(bus, STREAK_NOTES[i], t0 + i * 0.09, 0.18);
    }
  };

  const finish = (g: MemoryGame) => {
    if (!level) return;
    const stars = starsFor(totalPairs(g), g.misses);
    let newBest = false;
    if (g.players === 1) {
      const key = progressKey(level.id, difficulty, mode);
      const old = progressRef.current[key];
      newBest = !!old && g.tries < old.tries;
      const next = recordResult(progressRef.current, key, stars, g.tries);
      if (next !== progressRef.current) {
        progressRef.current = next;
        setProgress(next);
        save(PROGRESS_KEY, JSON.stringify(next));
      }
    }
    timersRef.current.push(
      setTimeout(() => {
        setResult({ stars, tries: g.tries, bestStreak: g.bestStreak, newBest, scores: g.scores });
        setStreakBadge(null);
        audioManager.chime();
        audioManager.playFile("/sounds/voices/great-job.mp3");
        engineRef.current?.confetti(window.innerWidth / 2, window.innerHeight / 3, 60);
      }, FINISH_MS)
    );
  };

  /** 判定翻開的兩張，連同音效與特效 */
  const settle = (g: MemoryGame): MemoryGame => {
    if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current);
    pendingTimerRef.current = null;
    if (!isPending(g)) return g;
    const hit = pendingIsMatch(g);
    const name = itemsById.get(g.cards[g.faceUp[0]].itemId)?.name;
    const next = resolvePair(g);
    if (!hit) {
      audioManager.wrong();
      return next;
    }
    const { x, y } = lastTapRef.current;
    engineRef.current?.confetti(x, y, 20 + Math.min(next.streak, 5) * 8);
    audioManager.success();
    if (name) audioManager.speak(name);
    if (next.streak >= 2) {
      playStreak(next.streak);
      setStreakBadge({ n: next.streak, key: next.tries });
      timersRef.current.push(
        setTimeout(() => setStreakBadge((b) => (b && b.key === next.tries ? null : b)), STREAK_BADGE_MS)
      );
    }
    if (isComplete(next)) finish(next);
    return next;
  };

  /** 牌桌上按下去：找出按到哪一張牌 */
  const onTablePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
    let g = gameRef.current;
    if (!el || !g) return;
    const id = Number(el.dataset.card);
    // 還在等判定時又翻下一張：馬上判定，不用等牌蓋回去
    const settled = settle(g);
    if (settled !== g && !canFlip(settled, id)) {
      commit(settled);
      return;
    }
    g = settled;
    if (!canFlip(g, id)) return;

    audioManager.pop();
    g = flipCard(g, id);
    commit(g);
    if (isPending(g)) {
      lastTapRef.current = { x: e.clientX, y: e.clientY };
      pendingTimerRef.current = setTimeout(
        () => {
          const now = gameRef.current;
          if (now) commit(settle(now));
        },
        pendingIsMatch(g) ? MATCH_MS : diff.peekMs
      );
    }
  };

  // ---------- 選關卡 ----------
  if (!level || levelIdx === null || !game) {
    const pill = (active: boolean) =>
      `px-3.5 py-2 rounded-full text-base font-black transition-colors active:scale-95 ${
        active ? "bg-[#4FC3F7] text-white shadow" : "text-[#0288D1]"
      }`;
    return (
      <div className="flex flex-col items-center h-dvh overflow-y-auto p-6 pt-20 pb-10 gap-3 select-none">
        <h1 className="text-3xl md:text-4xl font-black text-[#4FC3F7] animate-bounce-in">🃏 記憶翻牌</h1>
        <p className="text-lg font-bold text-[#4A4A4A]">
          {mode === "shadow" ? "選一關，找出誰的影子！" : "選一關，找出一樣的配對！"}
        </p>
        <div className="flex gap-1 rounded-full bg-white/80 p-1.5 shadow">
          {MEMORY_DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={d.id === difficulty}
              onClick={() => chooseDifficulty(d.id)}
              className={pill(d.id === difficulty)}
            >
              {d.emoji} {d.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <div className="flex gap-1 rounded-full bg-white/80 p-1.5 shadow">
            {MEMORY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m.id === mode}
                onClick={() => chooseMode(m.id)}
                className={pill(m.id === mode)}
              >
                {m.emoji} {m.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1 rounded-full bg-white/80 p-1.5 shadow">
            {([1, 2] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={n === players}
                onClick={() => choosePlayers(n)}
                className={pill(n === players)}
              >
                {n === 1 ? "🙂 一個人" : "👫 兩個人"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 w-full max-w-2xl mt-1">
          {MEMORY_LEVELS.map((lv, i) => {
            const rec = progress[progressKey(lv.id, difficulty, mode)];
            return (
              <button
                key={lv.id}
                type="button"
                onClick={() => {
                  audioManager.pop();
                  startLevel(i);
                }}
                className="relative flex flex-col items-center rounded-3xl p-3 shadow-lg active:scale-95 transition-transform"
                style={{ backgroundColor: lv.color }}
              >
                <span className="text-sm font-black text-white/80">第 {i + 1} 關</span>
                <span className="text-5xl leading-none my-1">{lv.emoji}</span>
                <span className="text-xl font-black text-white">{lv.title}</span>
                {/* 這一關會出現的圖，先看三個 */}
                <span className="mt-2 flex gap-1 rounded-2xl bg-white/90 p-1.5">
                  {lv.items.slice(0, 3).map((it, k) => (
                    <span key={it.id} className="w-9 h-9 flex items-center justify-center overflow-hidden rounded-lg">
                      {mode === "shadow" && k === 1 ? it.renderShadow(36) : it.render(36)}
                    </span>
                  ))}
                </span>
                <span className="mt-1 text-xs font-bold text-white/90">
                  {pairsFor(lv.items.length, diff)} 對{rec ? `・最少翻 ${rec.tries} 次` : ""}
                </span>
                <span className="mt-1 rounded-full bg-white/85 px-2 py-0.5">
                  <Stars count={rec?.stars ?? 0} size={18} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- 翻牌 ----------
  const next = levelIdx + 1 < MEMORY_LEVELS.length ? levelIdx + 1 : null;
  const grid = bestGrid(game.cards.length, area.w, area.h, GAP);
  const iconSize = Math.round(grid.size * level.iconScale);
  const best = progress[progressKey(level.id, difficulty, mode)];
  const twoPlayers = game.players === 2;
  const winner = result ? winnerOf(result.scores) : -1;

  return (
    <div className="flex flex-col items-center h-dvh p-3 pt-4 gap-2 relative overflow-hidden select-none">
      <ParticleCanvas engineRef={engineRef} />

      <div className="z-10 flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-3 gap-y-1 pl-16">
        <p className="order-1 text-xl md:text-2xl font-black whitespace-nowrap" style={{ color: level.color }}>
          {level.emoji} {level.title}
          <span className="ml-2 text-base text-[#FF69B4]">
            {matchedPairs(game)} / {totalPairs(game)} 對
          </span>
        </p>
        <button
          type="button"
          onClick={toMenu}
          className="order-2 landscape:order-3 px-4 py-2 rounded-full bg-white text-base font-bold text-[#0288D1] shadow active:scale-95 whitespace-nowrap"
        >
          🗂️ 換關卡
        </button>
        <div className="order-3 landscape:order-2 w-full landscape:w-auto flex items-center justify-center gap-2 text-base font-black">
          {twoPlayers ? (
            TEAMS.map((t, i) => {
              const active = game.turn === i && !result;
              return (
                <span
                  key={t.name}
                  className="flex items-center gap-1 rounded-full px-3 py-1 transition-all duration-300"
                  style={
                    active
                      ? { backgroundColor: t.color, color: "white", transform: "scale(1.12)", boxShadow: "0 4px 10px rgba(0,0,0,0.2)" }
                      : { backgroundColor: "rgba(255,255,255,0.75)", color: t.color, opacity: 0.75 }
                  }
                >
                  {t.emoji} {t.name}
                  <span className="ml-1 rounded-full bg-white/90 px-2 text-[#4A4A4A]">{game.scores[i]}</span>
                </span>
              );
            })
          ) : (
            <>
              <span className="rounded-full bg-white/75 px-3 py-1 text-[#4A4A4A]">👆 翻了 {game.tries} 次</span>
              {best && <span className="rounded-full bg-white/75 px-3 py-1 text-[#F9A825]">🏅 最少 {best.tries} 次</span>}
            </>
          )}
        </div>
      </div>

      <div ref={areaRef} className="z-10 flex-1 min-h-0 w-full flex items-center justify-center relative">
        <div
          key={dealId}
          className="grid touch-manipulation"
          style={{ gap: GAP, gridTemplateColumns: `repeat(${grid.cols}, ${grid.size}px)`, gridAutoRows: `${grid.size}px` }}
          onPointerDown={onTablePointerDown}
        >
          {grid.size > 0 &&
            game.cards.map((card) => {
              const owner = game.owner[card.id];
              return (
                <Card
                  key={card.id}
                  id={card.id}
                  item={itemsById.get(card.itemId)!}
                  shadow={card.shadow}
                  up={owner >= 0 || game.faceUp.includes(card.id)}
                  matched={owner >= 0}
                  ring={twoPlayers && owner >= 0 ? TEAMS[owner].color : null}
                  size={grid.size}
                  iconSize={iconSize}
                  color={level.color}
                />
              );
            })}
        </div>

        {streakBadge && !result && (
          <div className="absolute inset-x-0 top-1 flex justify-center pointer-events-none">
            <span
              key={streakBadge.key}
              className="animate-bounce-in rounded-full bg-[#FF7043] px-5 py-2 text-xl font-black text-white shadow-lg"
            >
              🔥 連續 {streakBadge.n} 對！
            </span>
          </div>
        )}
      </div>

      {result && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 backdrop-blur-sm p-3">
          <div className="bg-white rounded-3xl p-6 landscape:p-4 text-center shadow-2xl animate-celebrate max-h-full overflow-y-auto flex flex-col landscape:flex-row landscape:items-center gap-4 landscape:gap-6">
            <div className="flex flex-col items-center gap-1">
              {twoPlayers ? (
                <>
                  <div className="text-5xl">{winner < 0 ? "🤝" : TEAMS[winner].emoji}</div>
                  <h2 className="text-3xl font-black" style={{ color: winner < 0 ? "#FF69B4" : TEAMS[winner].color }}>
                    {winner < 0 ? "平手！都好棒！" : `${TEAMS[winner].name}贏了！`}
                  </h2>
                  <p className="flex gap-3 text-xl font-black">
                    {TEAMS.map((t, i) => (
                      <span key={t.name} style={{ color: t.color }}>
                        {t.emoji} {result.scores[i]} 對
                      </span>
                    ))}
                  </p>
                </>
              ) : (
                <>
                  <Stars count={result.stars} size={48} />
                  <h2 className="text-3xl font-black text-[#FF69B4]">太厲害了！</h2>
                  <p className="text-lg font-bold text-gray-500">{level.title}全部配對成功！</p>
                  <p className="text-base font-bold text-[#4A4A4A]">
                    👆 翻了 {result.tries} 次
                    {result.newBest && <span className="ml-2 text-[#F9A825]">🏅 新紀錄！</span>}
                  </p>
                </>
              )}
              {result.bestStreak >= 2 && (
                <p className="text-base font-bold text-[#FF7043]">🔥 最多連續 {result.bestStreak} 對</p>
              )}
            </div>
            <div className="flex flex-col gap-2 min-w-[220px]">
              {next !== null && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.pop();
                    startLevel(next);
                  }}
                  className="px-6 py-3 rounded-2xl text-white font-bold text-lg active:scale-95 transition-transform"
                  style={{ backgroundColor: MEMORY_LEVELS[next].color }}
                >
                  下一關：{MEMORY_LEVELS[next].emoji} {MEMORY_LEVELS[next].title} ➡️
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  audioManager.pop();
                  startLevel(levelIdx);
                }}
                className="px-6 py-3 rounded-2xl bg-[#4FC3F7] text-white font-bold text-lg active:scale-95 transition-transform"
              >
                🔁 再玩一次
              </button>
              <button
                type="button"
                onClick={toMenu}
                className="px-6 py-2.5 rounded-2xl bg-gray-100 text-gray-600 font-bold text-base active:scale-95 transition-transform"
              >
                🗂️ 選關卡
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
