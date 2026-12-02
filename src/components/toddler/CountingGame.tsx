"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import ParticleCanvas from "@/components/baby/ParticleCanvas";
import {
  LEVELS,
  ROUNDS_PER_LEVEL,
  addStar,
  askText,
  cheerText,
  completeLevel,
  fitSize,
  getLevel,
  layoutRows,
  makeRound,
  nextLevelId,
  numberWord,
  stickerCount,
  type KindId,
  type LevelId,
  type Round,
} from "@/lib/counting/counting";
import { GridIcon, KindArt, PlateArt, SpeakerIcon, StarIcon, Sticker } from "@/components/toddler/counting/CountingArt";
import { progressStore } from "@/components/toddler/counting/store";

type Side = "left" | "right";

interface Play {
  /** 第幾題（當 key，換題時畫面重新跳進來） */
  id: number;
  levelId: LevelId;
  round: Round;
  /** 這一關答對幾題 */
  solved: number;
  /** 這一題答對了，等下一題 */
  done: boolean;
  /** 點過的東西（依點的順序），上面標數字 */
  counted: number[];
  /** 拿幾個：放到盤子上的東西（依放的順序） */
  plate: number[];
  /** 答錯過的選項：變淡，不能再點 */
  wrong: (number | Side)[];
  /** 剛答錯、正在搖的選項 */
  shake: number | Side | null;
  /** 正在一起數（這時候先不能點） */
  auto: boolean;
  /** 一起數完了：正確答案發亮 */
  hint: boolean;
}

type Overlay = "levelDone" | "picker" | null;

/** 一起數的時候，每數一個隔多久 */
const AUTO_STEP_MS = 700;
/** 答對後過多久換下一題 */
const NEXT_MS = 2200;

const BG = "linear-gradient(#FFF8E1, #FFECB3)";

function freshPlay(id: number, levelId: LevelId, round: Round, solved: number): Play {
  return { id, levelId, round, solved, done: false, counted: [], plate: [], wrong: [], shake: null, auto: false, hint: false };
}

/** 一排一排擺東西；children(i) 畫第 i 個 */
function Rows({ rows, size, start = 0, children }: { rows: number[]; size: number; start?: number; children: (i: number) => ReactNode }) {
  let i = start;
  const gap = Math.round(size * 0.16);
  return (
    <div className="flex flex-col items-center" style={{ gap }}>
      {rows.map((n, r) => {
        const row = Array.from({ length: n }, () => i++);
        return (
          <div key={r} className="flex justify-center" style={{ gap }}>
            {row.map((idx) => children(idx))}
          </div>
        );
      })}
    </div>
  );
}

/** 一個可以數的東西；badge 是點過之後標上去的數字 */
function Item({
  kind,
  size,
  badge,
  color,
  delay,
  onTap,
  dim = false,
}: {
  kind: KindId;
  size: number;
  badge?: number;
  color: string;
  delay: number;
  onTap?: (e: React.PointerEvent) => void;
  dim?: boolean;
}) {
  const b = Math.max(22, Math.round(size * 0.42));
  const Tag = onTap ? "button" : "span";
  return (
    <Tag
      {...(onTap ? { type: "button" as const, onPointerDown: onTap } : {})}
      className={`relative block shrink-0 animate-bounce-in ${onTap ? "cursor-pointer active:scale-90 transition-transform" : ""}`}
      style={{ width: size, height: size, animationDelay: `${delay}s`, animationFillMode: "both", opacity: dim ? 0.25 : 1, touchAction: "manipulation" }}
    >
      <KindArt id={kind} />
      {badge !== undefined && (
        <span
          key={badge}
          className="absolute flex items-center justify-center rounded-full font-black text-white shadow animate-bounce-in"
          style={{ width: b, height: b, right: -b * 0.25, top: -b * 0.25, background: color, fontSize: b * 0.6, border: "2px solid #fff" }}
        >
          {badge}
        </span>
      )}
    </Tag>
  );
}

/** 量 board 的大小，用來決定東西要畫多大 */
function useBoxSize(el: HTMLElement | null) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox((b) => (Math.abs(b.w - width) < 1 && Math.abs(b.h - height) < 1 ? b : { w: width, h: height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return box;
}

export default function CountingGame() {
  const { settings } = useSettings();
  const progress = useSyncExternalStore(progressStore.subscribe, progressStore.get, progressStore.getServer);
  const [play, setPlay] = useState<Play | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [boardEl, setBoardEl] = useState<HTMLDivElement | null>(null);
  const box = useBoxSize(boardEl);
  const engineRef = useRef<ParticleEngine | null>(null);
  const rngRef = useRef({ seed: 1 });
  const idRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current.length = 0;
  };

  const startRound = (levelId: LevelId, prev: Round | null, solved: number) => {
    clearTimers();
    const round = makeRound(getLevel(levelId), rngRef.current, prev);
    setPlay(freshPlay(++idRef.current, levelId, round, solved));
    later(() => audioManager.speak(askText(round)), 500);
  };

  const startLevel = (levelId: LevelId) => {
    progressStore.update((p) => (p.last === levelId ? p : { ...p, last: levelId }));
    setOverlay(null);
    startRound(levelId, null, 0);
  };

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  // 第一題：讀到上次玩到哪一關再出題（亂數種子用時間，每次進來題目不一樣）
  useEffect(() => {
    const id = setTimeout(() => {
      rngRef.current = { seed: (Date.now() % 2147483646) + 1 };
      const round = makeRound(getLevel(progressStore.get().last), rngRef.current, null);
      setPlay(freshPlay(++idRef.current, progressStore.get().last, round, 0));
    }, 0);
    // 切到背景時把正在唸的話停掉
    const onHide = () => {
      if (document.hidden && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
    document.addEventListener("visibilitychange", onHide);
    const timers = timersRef.current;
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", onHide);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (!play) return <div className="h-dvh" style={{ background: BG }} />;

  const { round } = play;
  const level = getLevel(play.levelId);
  const busy = play.done || play.auto;

  // ---------- 答對、答錯 ----------

  const win = (x: number, y: number, patch: Partial<Play> = {}) => {
    const solved = play.solved + 1;
    setPlay({ ...play, ...patch, done: true, solved, shake: null });
    progressStore.update(addStar);
    engineRef.current?.confetti(x, y, 28);
    audioManager.success();
    later(() => audioManager.speak(cheerText(round)), 300);
    later(() => {
      if (solved < ROUNDS_PER_LEVEL) {
        startRound(play.levelId, round, solved);
        return;
      }
      progressStore.update((p) => completeLevel(p, play.levelId));
      setOverlay("levelDone");
      audioManager.chime();
      audioManager.playFile("/sounds/voices/great-job.mp3");
      const w = window.innerWidth;
      const h = window.innerHeight;
      engineRef.current?.confetti(w / 2, h / 2, 40);
      later(() => {
        engineRef.current?.confetti(w * 0.2, h * 0.4, 25);
        engineRef.current?.confetti(w * 0.8, h * 0.4, 25);
      }, 350);
    }, NEXT_MS);
  };

  /** 答錯：不扣分，搖一搖，然後陪他一個一個數 */
  const miss = (choice: number | Side) => {
    const firstMiss = !play.hint && !play.auto;
    setPlay({ ...play, wrong: [...play.wrong, choice], shake: choice, counted: firstMiss ? [] : play.counted, auto: firstMiss || play.auto });
    audioManager.bubble();
    later(() => setPlay((p) => (p && p.shake === choice ? { ...p, shake: null } : p)), 450);
    if (!firstMiss) return;
    audioManager.speak("我們一起數數看");
    const order =
      round.mode === "compare"
        ? Array.from({ length: round.left.count + round.right.count }, (_, i) => i)
        : Array.from({ length: round.mode === "plus" ? round.a + round.b : round.mode === "count" ? round.count : 0 }, (_, i) => i);
    order.forEach((idx, step) => {
      later(() => {
        setPlay((p) => (p ? { ...p, counted: [...p.counted, idx] } : p));
        audioManager.pop();
        audioManager.speak(numberWord(spokenNumber(idx, step)));
      }, 1300 + step * AUTO_STEP_MS);
    });
    later(() => setPlay((p) => (p ? { ...p, auto: false, hint: true } : p)), 1300 + order.length * AUTO_STEP_MS + 200);
  };

  /** 一起數時唸的數字：比多少是左右兩邊各自從 1 數起 */
  const spokenNumber = (idx: number, step: number) =>
    round.mode === "compare" && idx >= round.left.count ? idx - round.left.count + 1 : step + 1;

  const answer = (num: number, e: React.PointerEvent) => {
    if (busy || play.wrong.includes(num) || (round.mode !== "count" && round.mode !== "plus")) return;
    if (num === round.answer) win(e.clientX, e.clientY);
    else miss(num);
  };

  const pickSide = (side: Side, e: React.PointerEvent) => {
    if (busy || round.mode !== "compare" || play.wrong.includes(side)) return;
    if (side === round.answer) win(e.clientX, e.clientY);
    else miss(side);
  };

  /** 點東西：標上數字並唸出來，幫忙數 */
  const tapItem = (idx: number) => {
    if (busy) return;
    audioManager.pop();
    if (play.counted.includes(idx)) return;
    const counted = [...play.counted, idx];
    setPlay({ ...play, counted });
    audioManager.speak(numberWord(counted.length));
  };

  /** 拿幾個：桌上的拿到盤子上；盤子上的點一下放回去 */
  const toPlate = (idx: number, e: React.PointerEvent) => {
    if (busy || round.mode !== "give") return;
    const plate = [...play.plate, idx];
    audioManager.pop();
    audioManager.speak(numberWord(plate.length));
    if (plate.length === round.target) win(e.clientX, e.clientY, { plate });
    else setPlay({ ...play, plate });
  };

  const fromPlate = (idx: number) => {
    if (busy) return;
    audioManager.bubble();
    setPlay({ ...play, plate: play.plate.filter((i) => i !== idx) });
  };

  // ---------- 畫面 ----------

  const tall = box.h > box.w * 1.1;
  const badgeOf = (idx: number) => {
    const at = play.counted.indexOf(idx);
    if (at < 0) return undefined;
    if (round.mode !== "compare") return at + 1;
    const leftSide = idx < round.left.count;
    return play.counted.slice(0, at + 1).filter((i) => (i < round.left.count) === leftSide).length;
  };

  let board: ReactNode = null;
  let side: ReactNode = null;

  const optionButtons = (options: number[], correct: number) => (
    <div className="flex landscape:flex-col items-center justify-center gap-4 landscape:gap-3">
      {options.map((num) => {
        const isWrong = play.wrong.includes(num);
        const glow = (play.hint && num === correct) || (play.done && num === correct);
        return (
          <button
            key={num}
            type="button"
            onPointerDown={(e) => answer(num, e)}
            className={`rounded-2xl flex items-center justify-center font-black text-white shadow-lg transition-all duration-200 cursor-pointer active:scale-95 ${
              play.shake === num ? "animate-wobble" : ""
            } ${glow ? "animate-pulse-glow ring-4 ring-[#81C784]" : ""}`}
            style={{
              width: "clamp(64px, min(22vw, 15dvh), 104px)",
              height: "clamp(64px, min(22vw, 15dvh), 104px)",
              fontSize: "clamp(30px, min(9vw, 7dvh), 46px)",
              background: play.done && num === correct ? "#81C784" : isWrong ? "#CFD8DC" : level.color,
              opacity: isWrong && !play.done ? 0.55 : 1,
              transform: play.done && num === correct ? "scale(1.1)" : undefined,
              touchAction: "manipulation",
            }}
          >
            {num}
          </button>
        );
      })}
    </div>
  );

  if (round.mode === "count") {
    const rows = layoutRows(round.count);
    const size = fitSize(box.w, box.h, Math.max(...rows), rows.length);
    board = (
      <div className="absolute inset-0 flex items-center justify-center">
        <Rows rows={rows} size={size}>
          {(i) => (
            <Item key={i} kind={round.kind} size={size} badge={badgeOf(i)} color={level.color} delay={i * 0.08} onTap={() => tapItem(i)} />
          )}
        </Rows>
      </div>
    );
    side = optionButtons(round.options, round.answer);
  } else if (round.mode === "plus") {
    const ra = layoutRows(round.a);
    const rb = layoutRows(round.b);
    const colsA = Math.max(...ra);
    const colsB = Math.max(...rb);
    // 左右排還是上下排，看哪一種東西可以畫得比較大
    const wide = fitSize(box.w, box.h, colsA + colsB + 1, Math.max(ra.length, rb.length));
    const stack = fitSize(box.w, box.h, Math.max(colsA, colsB), ra.length + rb.length + 0.8);
    const vertical = stack > wide;
    const size = Math.max(wide, stack);
    board = (
      <div className={`absolute inset-0 flex items-center justify-center ${vertical ? "flex-col" : ""}`} style={{ gap: size * 0.2 }}>
        <Rows rows={ra} size={size}>
          {(i) => <Item key={i} kind={round.kind} size={size} badge={badgeOf(i)} color={level.color} delay={i * 0.08} onTap={() => tapItem(i)} />}
        </Rows>
        <span className="font-black text-[#8D6E63] leading-none" style={{ fontSize: size * 0.7 }}>
          +
        </span>
        <div className="rounded-3xl bg-white/80 border-4 border-dashed" style={{ padding: size * 0.12, borderColor: level.color }}>
          <Rows rows={rb} size={size} start={round.a}>
            {(i) => (
              <Item
                key={i}
                kind={round.kind}
                size={size}
                badge={badgeOf(i)}
                color={level.color}
                delay={0.5 + (i - round.a) * 0.15}
                onTap={() => tapItem(i)}
              />
            )}
          </Rows>
        </div>
      </div>
    );
    side = optionButtons(round.options, round.answer);
  } else if (round.mode === "compare") {
    const panelW = tall ? box.w : box.w / 2 - 8;
    const panelH = tall ? box.h / 2 - 8 : box.h;
    const rl = layoutRows(round.left.count);
    const rr = layoutRows(round.right.count);
    // 兩邊畫一樣大，比較公平
    const size = Math.min(
      fitSize(panelW - 16, panelH - 16, Math.max(...rl), rl.length),
      fitSize(panelW - 16, panelH - 16, Math.max(...rr), rr.length)
    );
    const panel = (s: Side) => {
      const info = round[s];
      const rows = s === "left" ? rl : rr;
      const start = s === "left" ? 0 : round.left.count;
      const isWrong = play.wrong.includes(s);
      const glow = (play.hint || play.done) && round.answer === s;
      const shown = play.counted.filter((i) => (i < round.left.count) === (s === "left")).length;
      return (
        <button
          type="button"
          onPointerDown={(e) => pickSide(s, e)}
          className={`relative flex-1 min-w-0 min-h-0 flex items-center justify-center rounded-3xl cursor-pointer transition-all ${
            play.shake === s ? "animate-wobble" : ""
          } ${glow ? "animate-pulse-glow" : ""}`}
          style={{
            background: glow ? "#E8F5E9" : "rgba(255,255,255,0.7)",
            border: `4px solid ${glow ? "#81C784" : isWrong ? "#CFD8DC" : level.color}`,
            touchAction: "manipulation",
          }}
        >
          <Rows rows={rows} size={size} start={start}>
            {(i) => <Item key={i} kind={info.kind} size={size} badge={badgeOf(i)} color={level.color} delay={(i - start) * 0.07} />}
          </Rows>
          {(play.hint || play.done) && shown === info.count && (
            <span
              className="absolute left-2 top-2 flex items-center justify-center rounded-full font-black text-white shadow animate-bounce-in"
              style={{ width: 44, height: 44, fontSize: 26, background: glow ? "#66BB6A" : "#B0BEC5" }}
            >
              {info.count}
            </span>
          )}
        </button>
      );
    };
    board = (
      <div className={`absolute inset-0 flex gap-4 ${tall ? "flex-col" : ""}`}>
        {panel("left")}
        {panel("right")}
      </div>
    );
  } else {
    // 拿幾個：上（左）邊是一堆東西，下（右）邊是盤子
    const pileRows = layoutRows(round.pile);
    const plateRows = layoutRows(Math.max(1, round.target));
    const areaW = tall ? box.w : box.w / 2 - 8;
    const areaH = tall ? box.h / 2 - 8 : box.h;
    const size = Math.min(
      fitSize(areaW, areaH, Math.max(...pileRows), pileRows.length),
      fitSize(areaW * 0.85, areaH * 0.8, Math.max(...plateRows), plateRows.length)
    );
    const onPlate = layoutRows(play.plate.length);
    board = (
      <div className={`absolute inset-0 flex gap-4 ${tall ? "flex-col" : ""}`}>
        <div className="flex-1 min-h-0 min-w-0 flex items-center justify-center">
          <Rows rows={pileRows} size={size}>
            {(i) =>
              play.plate.includes(i) ? (
                <span key={i} className="block shrink-0 rounded-full border-4 border-dashed border-black/10" style={{ width: size, height: size }} />
              ) : (
                <Item key={i} kind={round.kind} size={size} color={level.color} delay={i * 0.06} onTap={(e) => toPlate(i, e)} />
              )
            }
          </Rows>
        </div>
        <div className="relative flex-1 min-h-0 min-w-0 flex items-center justify-center">
          <div className="absolute inset-x-0 bottom-[6%] top-[30%]">
            <PlateArt />
          </div>
          <div className="relative">
            <Rows rows={onPlate} size={size}>
              {(n) => {
                const idx = play.plate[n];
                return <Item key={idx} kind={round.kind} size={size} badge={n + 1} color={level.color} delay={0} onTap={() => fromPlate(idx)} />;
              }}
            </Rows>
          </div>
        </div>
      </div>
    );
    side = (
      <div className="flex landscape:flex-col items-center justify-center gap-3">
        <span
          className="flex items-center justify-center rounded-2xl font-black text-white shadow-lg"
          style={{
            width: "clamp(64px, min(22vw, 15dvh), 104px)",
            height: "clamp(64px, min(22vw, 15dvh), 104px)",
            fontSize: "clamp(34px, min(10vw, 8dvh), 52px)",
            background: play.done ? "#81C784" : level.color,
          }}
        >
          {round.target}
        </span>
        <div className="flex flex-wrap justify-center gap-1.5 max-w-[160px] landscape:max-w-[88px]">
          {Array.from({ length: round.target }, (_, i) => (
            <span
              key={i}
              className="block rounded-full transition-colors"
              style={{ width: 16, height: 16, background: i < play.plate.length ? level.color : "#fff", border: `3px solid ${level.color}` }}
            />
          ))}
        </div>
      </div>
    );
  }

  const next = nextLevelId(play.levelId);

  return (
    <div className="relative h-dvh flex flex-col overflow-hidden select-none" style={{ background: BG }}>
      <ParticleCanvas engineRef={engineRef} />

      {/* 上方：這一關的星星、選關卡 */}
      <header className="z-10 shrink-0 flex items-center gap-2 pl-[84px] pr-3 h-[76px] landscape:h-14">
        <div className="flex-1 flex items-center justify-center gap-1" aria-label={`這一關答對 ${play.solved} 題`}>
          {Array.from({ length: ROUNDS_PER_LEVEL }, (_, i) => (
            <span key={i} className={`block w-7 h-7 landscape:w-6 landscape:h-6 ${i < play.solved ? "animate-bounce-in" : ""}`}>
              <StarIcon filled={i < play.solved} />
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            audioManager.pop();
            setOverlay("picker");
          }}
          className="flex items-center gap-1.5 h-12 px-3 rounded-full text-white font-black shadow-md active:scale-95"
          style={{ background: level.color }}
        >
          <span className="block w-5 h-5">
            <GridIcon />
          </span>
          <span className="text-base whitespace-nowrap">{level.title}</span>
        </button>
      </header>

      {/* 題目（點喇叭再唸一次） */}
      <div className="z-10 shrink-0 flex items-center justify-center gap-2 px-3">
        <p className="text-xl md:text-2xl font-black text-[#5D4037] text-center">{askText(round, true)}</p>
        <button
          type="button"
          aria-label="再唸一次"
          onClick={() => audioManager.speak(askText(round))}
          className="shrink-0 w-10 h-10 p-2 rounded-full bg-white text-[#8D6E63] shadow active:scale-90"
        >
          <SpeakerIcon />
        </button>
      </div>

      {/* 中間：東西；旁邊：選項 */}
      <main className="z-10 flex-1 min-h-0 flex flex-col landscape:flex-row gap-3 p-3 pb-5 landscape:pb-3">
        <div ref={setBoardEl} key={play.id} className="relative flex-1 min-h-0 min-w-0">
          {box.w > 0 && board}
        </div>
        {side && <div className="shrink-0 flex items-center justify-center landscape:px-2">{side}</div>}
      </main>

      {play.done && (
        <div className="absolute inset-x-0 top-[22%] landscape:top-[46%] z-20 flex justify-center pointer-events-none">
          <span className="px-5 py-2 rounded-full bg-white/90 text-2xl font-black text-[#66BB6A] shadow-lg animate-celebrate">答對了！好棒！</span>
        </div>
      )}

      {/* 過關：拿到貼紙 */}
      {overlay === "levelDone" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/30 p-4">
          <div className="flex landscape:flex-row flex-col items-center gap-4 rounded-3xl bg-white p-6 shadow-2xl animate-bounce-in max-w-[92vw]">
            <span className="block w-40 h-40 landscape:w-32 landscape:h-32 animate-celebrate">
              <Sticker id={level.sticker} color={level.color} earned />
            </span>
            <div className="flex flex-col items-center gap-3">
              <p className="text-2xl font-black text-[#5D4037]">過關了！拿到貼紙！</p>
              <div className="flex gap-1">
                {Array.from({ length: ROUNDS_PER_LEVEL }, (_, i) => (
                  <span key={i} className="block w-8 h-8">
                    <StarIcon />
                  </span>
                ))}
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    audioManager.pop();
                    startLevel(play.levelId);
                  }}
                  className="h-14 px-5 rounded-full bg-[#ECEFF1] text-[#5D4037] text-lg font-black shadow active:scale-95"
                >
                  再玩一次
                </button>
                {next && (
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.pop();
                      startLevel(next);
                    }}
                    className="h-14 px-6 rounded-full text-white text-lg font-black shadow-lg active:scale-95"
                    style={{ background: getLevel(next).color }}
                  >
                    下一關：{getLevel(next).title}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 選關卡與貼紙簿 */}
      {overlay === "picker" && (
        <div className="absolute inset-0 z-30 overflow-y-auto p-4 pt-6" style={{ background: BG }}>
          <div className="mx-auto max-w-3xl flex flex-col gap-3">
            <div className="flex items-center gap-3 pl-[72px]">
              <span className="flex items-center gap-1 text-xl font-black text-[#F9A825]">
                <span className="block w-8 h-8">
                  <StarIcon />
                </span>
                {progress.stars}
              </span>
              <span className="text-lg font-black text-[#8D6E63]">
                貼紙 {stickerCount(progress)} / {LEVELS.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  audioManager.pop();
                  setOverlay(null);
                }}
                className="ml-auto h-12 px-5 rounded-full bg-white text-[#8D6E63] text-lg font-black shadow active:scale-95"
              >
                繼續玩
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {LEVELS.map((l, i) => {
                const earned = (progress.done[l.id] ?? 0) > 0;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      audioManager.pop();
                      startLevel(l.id);
                    }}
                    className={`flex flex-col items-center gap-1 rounded-3xl bg-white/80 p-3 shadow active:scale-95 ${
                      l.id === play.levelId ? "ring-4" : ""
                    }`}
                    style={{ ["--tw-ring-color" as string]: l.color }}
                  >
                    <span className="block w-20 h-20 landscape:w-16 landscape:h-16">
                      <Sticker id={l.sticker} color={l.color} earned={earned} />
                    </span>
                    <span className="text-base font-black" style={{ color: l.color }}>
                      {i + 1}. {l.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
