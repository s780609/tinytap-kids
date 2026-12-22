"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import ParticleCanvas from "@/components/baby/ParticleCanvas";
import {
  ROUNDS_PER_LEVEL,
  addStar,
  arrange,
  askText,
  cheerText,
  completeLevel,
  countPhrase,
  getKind,
  getLevel,
  itemTotal,
  makeRound,
  nextLevelId,
  numberWord,
  type KindId,
  type LevelId,
  type Round,
} from "@/lib/counting/counting";
import { buzz } from "@/lib/utils/haptics";
import { Star } from "@/components/ui/icons";
import { ResultCard, RoundButton, ToyButton } from "@/components/ui/kit";
import { TONES, toneVars } from "@/components/ui/tones";
import { PlateArt, Sticker } from "@/components/toddler/counting/CountingArt";
import { CountItem, Rows } from "@/components/toddler/counting/CountItem";
import LevelPicker from "@/components/toddler/counting/LevelPicker";
import { Dots, NumberBlock } from "@/components/toddler/counting/NumberBlock";
import { KIND_SCENES, LEVEL_TONES } from "@/components/toddler/counting/levelTones";
import { progressStore } from "@/components/toddler/counting/progressStore";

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
const AUTO_STEP_MS = 650;
/** 答對後過多久換下一題 */
const NEXT_MS = 2200;

function freshPlay(id: number, levelId: LevelId, round: Round, solved: number): Play {
  return { id, levelId, round, solved, done: false, counted: [], plate: [], wrong: [], shake: null, auto: false, hint: false };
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
  const [boardEl, setBoardEl] = useState<HTMLElement | null>(null);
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

  if (!play) return <div className="count-play" />;

  const { round } = play;
  const level = getLevel(play.levelId);
  const tone = LEVEL_TONES[play.levelId];
  const color = TONES[tone].face;
  const busy = play.done || play.auto;

  // ---------- 答對、答錯 ----------

  /** 手指按下去的地方：答對時從那裡撒彩帶 */
  type Spot = { clientX: number; clientY: number };

  const win = (x: number, y: number, patch: Partial<Play> = {}) => {
    const solved = play.solved + 1;
    setPlay({ ...play, ...patch, done: true, solved, shake: null });
    progressStore.update(addStar);
    engineRef.current?.confetti(x, y, 28);
    audioManager.success();
    buzz("success");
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
    audioManager.bubble();
    later(() => setPlay((p) => (p && p.shake === choice ? { ...p, shake: null } : p)), 450);
    const base = { ...play, wrong: [...play.wrong, choice], shake: choice };
    if (!firstMiss) {
      setPlay(base);
      return;
    }
    const all = Array.from({ length: itemTotal(round) }, (_, i) => i);
    if (round.mode === "compare") {
      // 比多少：兩邊直接標上數字，唸給他聽，再讓他選一次
      setPlay({ ...base, counted: all, hint: true });
      const { left, right } = round;
      audioManager.speak(`${countPhrase(left.count, getKind(left.kind))}和${countPhrase(right.count, getKind(right.kind))}，哪邊比較多？`);
      return;
    }
    // 數數量、加加看：陪他一個一個數
    setPlay({ ...base, counted: [], auto: true });
    audioManager.speak("我們一起數數看");
    all.forEach((idx) => {
      later(() => {
        setPlay((p) => (p ? { ...p, counted: [...p.counted, idx] } : p));
        audioManager.pop();
        audioManager.speak(numberWord(idx + 1));
      }, 1300 + idx * AUTO_STEP_MS);
    });
    later(() => setPlay((p) => (p ? { ...p, auto: false, hint: true } : p)), 1300 + all.length * AUTO_STEP_MS + 200);
  };

  const answer = (num: number, e: Spot) => {
    if (busy || play.wrong.includes(num) || (round.mode !== "count" && round.mode !== "plus")) return;
    if (num === round.answer) win(e.clientX, e.clientY);
    else miss(num);
  };

  const pickSide = (side: Side, e: Spot) => {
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
    // 全部數完：說一次一共幾個，題目上的積木也變成那個數字，再去找一樣的
    if (counted.length === itemTotal(round) && (round.mode === "count" || round.mode === "plus")) {
      later(() => audioManager.speak(`一共${countPhrase(counted.length, getKind(round.kind))}`), 900);
    }
  };

  /** 拿幾個：桌上的拿到盤子上；盤子上的點一下放回去 */
  const toPlate = (idx: number, e: Spot) => {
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

  const stateOf = (num: number, correct: number) => {
    if (num === correct && play.done) return "right";
    if (play.shake === num) return "wrong";
    if (play.wrong.includes(num)) return "out";
    return num === correct && play.hint ? "hint" : "idle";
  };

  const item = (i: number, kind: KindId, size: number, delay: number) => (
    <CountItem key={i} kind={kind} size={size} badge={badgeOf(i)} color={color} delay={delay} onTap={() => tapItem(i)} />
  );

  /** 題目旁邊的積木：數到幾就變成幾（拿幾個的是要拿的數量） */
  let tile: number | null = null;

  if (round.mode === "count") {
    const { rows, size } = arrange(round.count, box.w - 24, box.h - 24);
    board = (
      <div className="count-scene" data-scene={KIND_SCENES[round.kind]}>
        <Rows rows={rows} size={size}>
          {(i) => item(i, round.kind, size, i * 0.08)}
        </Rows>
      </div>
    );
    tile = play.done ? round.answer : play.counted.length;
  } else if (round.mode === "plus") {
    // 直的畫面上下兩堆、橫的左右兩堆，兩邊的東西一樣大
    const w = (tall ? box.w : box.w / 2 - 14) - 24;
    const h = (tall ? box.h / 2 - 14 : box.h) - 24;
    const a = arrange(round.a, w, h);
    const b = arrange(round.b, w, h);
    const size = Math.min(a.size, b.size);
    board = (
      <div className={`absolute inset-0 flex gap-7 ${tall ? "flex-col" : ""}`}>
        <div className="count-scene" data-scene={KIND_SCENES[round.kind]}>
          <Rows rows={a.rows} size={size}>
            {(i) => item(i, round.kind, size, i * 0.08)}
          </Rows>
        </div>
        <div className="count-scene" data-scene={KIND_SCENES[round.kind]}>
          <Rows rows={b.rows} size={size} start={round.a}>
            {(i) => item(i, round.kind, size, 0.5 + (i - round.a) * 0.15)}
          </Rows>
        </div>
        <span className="count-plus" style={toneVars(tone)} aria-hidden>
          <svg viewBox="0 0 24 24" className="block h-9 w-9" fill="none" stroke="currentColor" strokeWidth={4.5} strokeLinecap="round">
            <path d="M12 4.5v15M4.5 12h15" />
          </svg>
        </span>
      </div>
    );
    tile = play.done ? round.answer : play.counted.length;
  } else if (round.mode === "compare") {
    // 左邊留一條給「一共幾個」的牌子，才不會蓋到東西
    const w = (tall ? box.w : box.w / 2 - 6) - 28 - 60;
    const h = (tall ? box.h / 2 - 6 : box.h) - 28;
    const rl = arrange(round.left.count, w, h);
    const rr = arrange(round.right.count, w, h);
    // 兩邊畫一樣大，比較公平
    const size = Math.min(rl.size, rr.size);
    const panel = (s: Side) => {
      const info = round[s];
      const rows = s === "left" ? rl.rows : rr.rows;
      const start = s === "left" ? 0 : round.left.count;
      const isWrong = play.wrong.includes(s);
      const glow = (play.hint || play.done) && round.answer === s;
      const shown = play.counted.filter((i) => (i < round.left.count) === (s === "left")).length;
      return (
        <button
          type="button"
          aria-label={`${info.count} ${getKind(info.kind).unit}${getKind(info.kind).label}`}
          onPointerDown={(e) => pickSide(s, e)}
          onClick={(e) => {
            // 鍵盤按的
            if (e.detail === 0) pickSide(s, { clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 });
          }}
          className={`count-scene count-side ${play.shake === s ? "animate-wobble" : ""}`}
          data-scene={KIND_SCENES[info.kind]}
          data-state={glow ? "right" : isWrong ? "out" : undefined}
          data-total={play.hint || play.done || undefined}
        >
          <Rows rows={rows} size={size} start={start}>
            {(i) => <CountItem key={i} kind={info.kind} size={size} badge={badgeOf(i)} color={color} delay={(i - start) * 0.07} />}
          </Rows>
          {(play.hint || play.done) && shown === info.count && (
            <span className="count-total" style={toneVars(glow ? "green" : "white")}>
              {info.count}
              <Dots n={info.count} />
            </span>
          )}
        </button>
      );
    };
    board = (
      <div className={`absolute inset-0 flex gap-3 ${tall ? "flex-col" : ""}`}>
        {panel("left")}
        {panel("right")}
      </div>
    );
  } else {
    // 拿幾個：上（左）邊是一堆東西，下（右）邊是盤子
    const w = tall ? box.w : box.w / 2 - 6;
    const h = tall ? box.h / 2 - 6 : box.h;
    const pile = arrange(round.pile, w - 24, h - 24);
    const plate = arrange(round.target, w * 0.72, h * 0.72);
    const onPlate = arrange(Math.max(1, play.plate.length), w * 0.72, h * 0.72);
    board = (
      <div className={`absolute inset-0 flex gap-3 ${tall ? "flex-col" : ""}`}>
        <div className="count-scene" data-scene={KIND_SCENES[round.kind]}>
          <Rows rows={pile.rows} size={pile.size}>
            {(i) =>
              play.plate.includes(i) ? (
                <span key={i} className="block shrink-0 rounded-full border-4 border-dashed border-ink/15" style={{ width: pile.size, height: pile.size }} />
              ) : (
                <CountItem key={i} kind={round.kind} size={pile.size} color={color} delay={i * 0.06} onTap={(e) => toPlate(i, e)} />
              )
            }
          </Rows>
        </div>
        <div className="count-plate">
          <PlateArt />
          <div className="relative">
            {play.plate.length > 0 && (
              <Rows rows={onPlate.rows} size={plate.size}>
                {(n) => {
                  const idx = play.plate[n];
                  return (
                    <CountItem key={idx} kind={round.kind} size={plate.size} badge={n + 1} color={color} delay={0} onTap={() => fromPlate(idx)} />
                  );
                }}
              </Rows>
            )}
          </div>
        </div>
      </div>
    );
    tile = round.target;
  }

  /** 剛數到的那個數字，大大的跳出來 */
  const popping = round.mode === "give" ? play.plate.length : round.mode === "compare" ? 0 : play.counted.length;
  const question = askText(round, true).replace("？", "");

  const next = nextLevelId(play.levelId);

  return (
    <div className="count-play select-none">
      <header className="count-head">
        <div className="count-stars" role="img" aria-label={`這一關答對 ${play.solved} 題`}>
          {Array.from({ length: ROUNDS_PER_LEVEL }, (_, i) => (
            <span key={i} className={i < play.solved ? "animate-bounce-in" : ""}>
              <Star on={i < play.solved} size={26} />
            </span>
          ))}
        </div>
        <ToyButton
          icon="grid"
          tone={tone}
          onClick={() => {
            audioManager.pop();
            setOverlay("picker");
          }}
        >
          {level.title}
        </ToyButton>
      </header>

      {/* 題目（點喇叭再唸一次） */}
      <div className="count-ask">
        <RoundButton label="再唸一次" icon="volume" onClick={() => audioManager.speak(askText(round))} />
        <p className="text-balance">{play.done ? cheerText(round) : question}</p>
        {tile !== null && (
          <span
            key={tile}
            className="count-tile"
            data-empty={tile === 0 || undefined}
            style={toneVars(play.done ? "green" : tone)}
          >
            {tile === 0 ? "?" : tile}
            <Dots n={tile} />
          </span>
        )}
      </div>

      {/* 中間：東西；下面（橫拿在右邊）：數字積木 */}
      <main ref={setBoardEl} key={play.id} className="count-board">
        {box.w > 0 && board}
        {popping > 0 && !play.done && (
          <span key={popping} className="count-pop" style={{ color }} aria-hidden>
            {popping}
          </span>
        )}
      </main>
      {(round.mode === "count" || round.mode === "plus") && (
        <div className="count-answers">
          <div className="count-options">
            {round.options.map((num) => (
              <NumberBlock key={num} n={num} tone={tone} state={stateOf(num, round.answer)} onPick={(e) => answer(num, e)} />
            ))}
          </div>
        </div>
      )}

      {/* 過關：拿到貼紙 */}
      {overlay === "levelDone" && (
        <ResultCard
          title="過關了！"
          message={(progress.done[play.levelId] ?? 0) > 1 ? "五題都答對了！" : "拿到一張新貼紙！"}
          art={
            <span className="mx-auto block h-40 w-40 star-stamp">
              <Sticker id={level.sticker} color={color} earned />
            </span>
          }
          actions={
            <>
              {next && (
                <ToyButton
                  size="lg"
                  icon="next"
                  tone={LEVEL_TONES[next]}
                  onClick={() => {
                    audioManager.pop();
                    startLevel(next);
                  }}
                >
                  下一關：{getLevel(next).title}
                </ToyButton>
              )}
              <span className="flex w-full justify-center gap-3">
                <ToyButton
                  icon="restart"
                  onClick={() => {
                    audioManager.pop();
                    startLevel(play.levelId);
                  }}
                >
                  再玩一次
                </ToyButton>
                <ToyButton
                  icon="grid"
                  onClick={() => {
                    audioManager.pop();
                    setOverlay("picker");
                  }}
                >
                  看貼紙
                </ToyButton>
              </span>
            </>
          }
        />
      )}

      {overlay === "picker" && (
        <LevelPicker
          current={play.levelId}
          progress={progress}
          onPick={(id) => {
            audioManager.pop();
            startLevel(id);
          }}
          onClose={() => {
            audioManager.pop();
            // 這一關已經過了（從過關畫面打開的）：繼續玩就是下一關
            if (play.solved >= ROUNDS_PER_LEVEL) startLevel(next ?? play.levelId);
            else setOverlay(null);
          }}
        />
      )}
      <ParticleCanvas engineRef={engineRef} />
    </div>
  );
}
