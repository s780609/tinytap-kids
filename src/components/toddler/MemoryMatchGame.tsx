"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { MEMORY_DIFFICULTIES, bestGrid, pairsFor, type MemoryDifficulty } from "@/lib/memory/deck";
import {
  MEMORY_MODES,
  canFlip,
  clearMissRun,
  dealCards,
  flipCard,
  hintCards,
  isComplete,
  isPending,
  matchedPairs,
  needsHint,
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
import { buzz } from "@/lib/utils/haptics";
import ParticleCanvas from "@/components/baby/ParticleCanvas";
import BearSvg from "@/components/svg/animals/BearSvg";
import RabbitSvg from "@/components/svg/animals/RabbitSvg";
import { ResultCard, RoundButton, ToyButton } from "@/components/ui/kit";
import { TONES } from "@/components/ui/tones";
import MemoryCard from "@/components/toddler/memory/MemoryCard";
import MemoryMenu from "@/components/toddler/memory/MemoryMenu";
import { MEMORY_LEVELS } from "@/components/toddler/memory/memoryLevels";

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
/** 發完牌多久後全部翻開；每張牌錯開多久翻，像波浪一樣 */
const DEAL_MS = 700;
const WAVE_MS = 22;
/** 翻錯很多次之後，停下來想多久才提示 */
const HINT_WAIT_MS = 1800;

/** 兩個人玩的兩隊 */
const TEAMS = [
  { name: "小熊", Face: BearSvg, color: TONES.orange.edge },
  { name: "小兔", Face: RabbitSvg, color: TONES.purple.face },
];

/**
 * 開頭的「先看一眼」：deal 發牌（蓋著）→ open 全部翻開 → closing 一張一張蓋回去 → play 開始玩
 */
type Stage = "deal" | "open" | "closing" | "play";

/** 連續配對的音階：連得越多、爬得越高 */
const STREAK_NOTES = [659.25, 783.99, 987.77, 1174.66, 1318.51];

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 無痕模式等存不了就算了
  }
}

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
  const [stage, setStage] = useState<Stage>("play");
  /** 正在悄悄提示的牌 */
  const [nudged, setNudged] = useState<number[]>([]);

  const gameRef = useRef<MemoryGame | null>(null);
  const progressRef = useRef<MemoryProgress>({});
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 「先看一眼」還沒跑完的計時器 */
  const lookTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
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
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    [...timersRef.current, ...lookTimersRef.current].forEach(clearTimeout);
    timersRef.current = [];
    lookTimersRef.current = [];
  };

  /** 看完了：一張一張蓋回去，開始玩 */
  const closeCards = (count: number) => {
    lookTimersRef.current.forEach(clearTimeout);
    setStage("closing");
    audioManager.whoosh();
    lookTimersRef.current = [setTimeout(() => setStage("play"), count * WAVE_MS + 340)];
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
    setNudged([]);
    commit(newGame(cards, players));
    // 先全部翻開看一眼，再蓋回去
    setStage("deal");
    lookTimersRef.current = [
      setTimeout(() => {
        setStage("open");
        audioManager.whoosh();
        audioManager.speak("先看一看，記起來喔");
      }, DEAL_MS),
      setTimeout(() => closeCards(cards.length), DEAL_MS + cards.length * WAVE_MS + diff.lookMs),
    ];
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
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      [...timersRef.current, ...lookTimersRef.current].forEach(clearTimeout);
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
    buzz("success");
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

  /** 翻錯很多次又停下來想：讓一對牌輕輕晃一下 */
  const watchHint = (g: MemoryGame) => {
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = null;
    setNudged([]);
    if (!needsHint(g)) return;
    hintTimerRef.current = setTimeout(() => {
      const now = gameRef.current;
      if (!now || !needsHint(now)) return;
      setNudged(hintCards(now));
      commit(clearMissRun(now));
    }, HINT_WAIT_MS);
  };

  /** 翻一張牌；(x, y) 是手指的位置，配對成功時從那裡撒彩帶 */
  const tapCard = (id: number, x: number, y: number) => {
    let g = gameRef.current;
    if (!g) return;
    if (stage !== "play") {
      // 還在先看一眼：點到哪張就唸出牠的名字，幫忙記
      const item = itemsById.get(g.cards[id].itemId);
      if (stage === "open" && item) {
        audioManager.pop();
        audioManager.speak(item.name);
        setNudged([id]);
      }
      return;
    }
    // 還在等判定時又翻下一張：馬上判定，不用等牌蓋回去
    const settled = settle(g);
    if (settled !== g && !canFlip(settled, id)) {
      commit(settled);
      watchHint(settled);
      return;
    }
    g = settled;
    if (!canFlip(g, id)) return;

    audioManager.pop();
    g = flipCard(g, id);
    commit(g);
    watchHint(g);
    if (isPending(g)) {
      lastTapRef.current = { x, y };
      pendingTimerRef.current = setTimeout(
        () => {
          const now = gameRef.current;
          if (!now) return;
          const done = settle(now);
          commit(done);
          watchHint(done);
        },
        pendingIsMatch(g) ? MATCH_MS : diff.peekMs
      );
    }
  };

  const cardIdOf = (e: React.SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
    return el ? Number(el.dataset.card) : null;
  };

  // ---------- 選關卡 ----------
  if (!level || levelIdx === null || !game) {
    return (
      <MemoryMenu
        difficulty={difficulty}
        mode={mode}
        players={players}
        progress={progress}
        onDifficulty={chooseDifficulty}
        onMode={chooseMode}
        onPlayers={choosePlayers}
        onStart={(i) => {
          audioManager.pop();
          startLevel(i);
        }}
      />
    );
  }

  // ---------- 翻牌 ----------
  const next = levelIdx + 1 < MEMORY_LEVELS.length ? levelIdx + 1 : null;
  const grid = bestGrid(game.cards.length, area.w, area.h, GAP);
  const best = progress[progressKey(level.id, difficulty, mode)];
  const twoPlayers = game.players === 2;
  const winner = result ? winnerOf(result.scores) : -1;
  const looking = stage === "deal" || stage === "open";
  const firstOf = grid.rowSizes.map((_, r) => grid.rowSizes.slice(0, r).reduce((a, b) => a + b, 0));
  const WinnerFace = winner >= 0 ? TEAMS[winner].Face : null;

  return (
    <div className="play-frame select-none" style={{ background: `linear-gradient(#fff, ${TONES[level.tone].soft})` }}>
      <div className="play-hud">
        {looking ? (
          <div className="play-hud-main" role="status">
            <p className="text-lg leading-tight font-black">
              先看一看<span className="memory-look-more">，記起來</span>
            </p>
            <span className="memory-look-track">
              <span
                className="memory-look-bar"
                style={{
                  backgroundColor: TONES[level.tone].face,
                  animationDuration: `${game.cards.length * WAVE_MS + diff.lookMs}ms`,
                  animationPlayState: stage === "open" ? "running" : "paused",
                }}
              />
            </span>
          </div>
        ) : twoPlayers ? (
          <div className="play-hud-main memory-teams">
            {TEAMS.map((t, i) => {
              const active = game.turn === i && !result;
              return (
                <span
                  key={t.name}
                  aria-label={`${t.name} ${game.scores[i]} 對${active ? "，輪到你了" : ""}`}
                  className="memory-team"
                  data-on={active || undefined}
                  style={{ "--team": t.color } as React.CSSProperties}
                >
                  <t.Face size={36} />
                  <span className="text-2xl font-black">{game.scores[i]}</span>
                </span>
              );
            })}
          </div>
        ) : (
          <div className="play-hud-main">
            <p className="text-xl leading-tight font-black">
              {matchedPairs(game)} / {totalPairs(game)} 對
            </p>
            <p className="text-sm font-bold opacity-75">
              <span className="whitespace-nowrap">翻了 {game.tries} 次</span>
              {best && <span className="memory-best whitespace-nowrap">最少 {best.tries} 次</span>}
            </p>
          </div>
        )}
        {looking ? (
          <RoundButton label="記好了，開始玩" icon="check" tone="green" disabled={stage === "deal"} onClick={() => closeCards(game.cards.length)} />
        ) : (
          <RoundButton label="選關卡" icon="grid" onClick={toMenu} />
        )}
      </div>

      <div ref={areaRef} className="memory-table">
        <div
          key={dealId}
          className="flex flex-col items-center"
          style={{ gap: GAP }}
          onPointerDown={(e) => {
            const id = cardIdOf(e);
            if (id !== null) tapCard(id, e.clientX, e.clientY);
          }}
          // 鍵盤按下去的 click：detail 是 0
          onClick={(e) => {
            const id = cardIdOf(e);
            if (e.detail === 0 && id !== null) tapCard(id, window.innerWidth / 2, window.innerHeight / 2);
          }}
        >
          {grid.w > 0 &&
            grid.rowSizes.map((count, r) => (
              <div key={r} className="flex justify-center" style={{ gap: GAP }}>
                {game.cards.slice(firstOf[r], firstOf[r] + count).map((card) => {
                  const owner = game.owner[card.id];
                  return (
                    <MemoryCard
                      key={card.id}
                      id={card.id}
                      item={itemsById.get(card.itemId)!}
                      level={level}
                      shadow={card.shadow}
                      up={stage === "open" || owner >= 0 || game.faceUp.includes(card.id)}
                      matched={owner >= 0}
                      ring={twoPlayers && owner >= 0 ? TEAMS[owner].color : null}
                      w={grid.w}
                      h={grid.h}
                      delay={stage === "play" ? 0 : card.id * WAVE_MS}
                      nudge={nudged.includes(card.id)}
                    />
                  );
                })}
              </div>
            ))}
        </div>

        {streakBadge && !result && (
          <div className="absolute inset-x-0 top-1 flex justify-center pointer-events-none">
            <span
              key={streakBadge.key}
              className="animate-bounce-in rounded-full px-5 py-2 text-xl font-black text-white shadow-lg"
              style={{ backgroundColor: TONES.orange.edge }}
            >
              連續 {streakBadge.n} 對！
            </span>
          </div>
        )}
      </div>

      {result && (
        <ResultCard
          title={!twoPlayers ? "全部找到了！" : winner < 0 ? "平手！都好棒！" : `${TEAMS[winner].name}隊贏了！`}
          stars={twoPlayers ? undefined : result.stars}
          art={
            twoPlayers ? (
              <span className="flex justify-center">
                {WinnerFace ? (
                  <WinnerFace size={120} />
                ) : (
                  <>
                    <BearSvg size={96} />
                    <RabbitSvg size={96} />
                  </>
                )}
              </span>
            ) : undefined
          }
          message={
            twoPlayers ? (
              `小熊 ${result.scores[0]} 對，小兔 ${result.scores[1]} 對`
            ) : (
              <>
                翻了 {result.tries} 次{result.newBest && "，是最少的一次！"}
              </>
            )
          }
          actions={
            <>
              {next !== null && (
                <ToyButton
                  size="lg"
                  tone={MEMORY_LEVELS[next].tone}
                  icon="next"
                  onClick={() => {
                    audioManager.pop();
                    startLevel(next);
                  }}
                >
                  下一關：{MEMORY_LEVELS[next].title}
                </ToyButton>
              )}
              <span className="flex w-full justify-center gap-3">
                <ToyButton
                  icon="restart"
                  onClick={() => {
                    audioManager.pop();
                    startLevel(levelIdx);
                  }}
                >
                  再玩一次
                </ToyButton>
                <ToyButton icon="grid" onClick={toMenu}>
                  選關卡
                </ToyButton>
              </span>
            </>
          }
        >
          {result.bestStreak >= 2 && <p className="text-base font-bold opacity-75">最多連續找到 {result.bestStreak} 對</p>}
        </ResultCard>
      )}
      <ParticleCanvas engineRef={engineRef} />
    </div>
  );
}
