"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import { Star } from "@/components/ui/icons";
import { buzz } from "@/lib/utils/haptics";
import { FRIENDS_KEY, addFriend, formatFriends, parseFriends } from "@/lib/hatch/friends";
import {
  CRACKS_TO_HATCH,
  HATCHLINGS,
  NEST_SIZE,
  applyTap,
  eggStyle,
  hopHeight,
  nearestEgg,
  newEgg,
  nextSinceGold,
  pokeWalker,
  retireExtra,
  spawnWalker,
  stepWalker,
  tapResult,
  walkTilt,
  walkerGone,
  type DinoKind,
  type EggKind,
  type EggState,
  type Hatchling,
  type Walker,
} from "@/lib/hatch/hatch";
import BabyBar, { BarButton } from "./BabyBar";
import { EggEyes, EggHalf, Nest } from "./EggArt";
import { FriendSheet, HatchlingArt } from "./HatchFriends";
import { HatOverlay } from "./HiderArt";
import ParticleCanvas from "./ParticleCanvas";
import { babySfx, playCall, sayName } from "./babySfx";
import { dinoRoar } from "./hatchSfx";

/** 孵出來後停多久再跳到草地上（期間每點一下重新計時） */
const SHOW_MS = 2600;
/** 孵出來後多久內再點不算（等蛋殼飛走） */
const HATCH_LOCK_MS = 600;
/** 小動物跳下去之後，多久滾來下一顆蛋 */
const NEXT_EGG_MS = 450;
/** 沒人碰多久，蛋會自己動一下（裡面有東西！） */
const IDLE_MS = 2600;

// 伺服器端先畫固定的第一窩（中間是恐龍蛋）；載入後才隨機挑動物，避免 hydration 不一致
const FIRST_KINDS: EggKind[] = ["plain", "dino", "plain"];
const FIRST: EggState[] = FIRST_KINDS.map((kind, i) => ({
  round: i,
  kind,
  style: i * 2,
  hatchling: 0,
  cracks: 0,
  hatched: false,
}));

const WOBBLE: Keyframe[] = [
  { transform: "rotate(0) scale(1, 1)" },
  { transform: "rotate(-13deg) scale(1.07, 0.9)", offset: 0.18 },
  { transform: "rotate(10deg) scale(0.95, 1.06)", offset: 0.4 },
  { transform: "rotate(-6deg) scale(1.03, 0.97)", offset: 0.62 },
  { transform: "rotate(3deg) scale(0.99, 1.01)", offset: 0.8 },
  { transform: "rotate(0) scale(1, 1)" },
];
const TWITCH: Keyframe[] = [
  { transform: "rotate(0)" },
  { transform: "rotate(-5deg)" },
  { transform: "rotate(4deg)" },
  { transform: "rotate(-2deg)" },
  { transform: "rotate(0)" },
];
const HOP: Keyframe[] = [
  { transform: "translateY(0) scale(1)" },
  { transform: "translateY(-18%) scale(1.06, 0.96)", offset: 0.4 },
  { transform: "translateY(0) scale(1)" },
];

interface WalkerView {
  id: number;
  hatchling: number;
  gold: boolean;
  lane: number;
}

export default function HatchGame() {
  const { settings } = useSettings();
  const [eggs, setEggs] = useState<(EggState | null)[]>(FIRST);
  const [walkers, setWalkers] = useState<WalkerView[]>([]);
  const [note, setNote] = useState<string>();
  /** 孵過的朋友（HATCHLINGS 的編號） */
  const [friends, setFriends] = useState<number[]>([]);
  const [showFriends, setShowFriends] = useState(false);
  const friendsRef = useRef<number[]>([]);
  const bookRef = useRef<HTMLButtonElement>(null);
  const eggsRef = useRef<(EggState | null)[]>(FIRST);
  const historyRef = useRef<number[]>([]);
  const sinceGoldRef = useRef(1);
  const roundRef = useRef(NEST_SIZE);
  const hatchedAtRef = useRef<number[]>(Array.from({ length: NEST_SIZE }, () => 0));
  const slotTimersRef = useRef<(ReturnType<typeof setTimeout> | null)[]>(Array.from({ length: NEST_SIZE }, () => null));
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastTapRef = useRef(0);
  const plinkRef = useRef(0);
  const starRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const slotEls = useRef<(HTMLDivElement | null)[]>([]);
  const eggEls = useRef<(HTMLDivElement | null)[]>([]);
  const chickEls = useRef<(HTMLSpanElement | null)[]>([]);
  const fieldRef = useRef<HTMLDivElement>(null);
  const fieldWRef = useRef(0);
  const walkersRef = useRef<Walker[]>([]);
  const walkerEls = useRef(new Map<number, { outer: HTMLSpanElement | null; inner: HTMLSpanElement | null }>());
  const walkerIdRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const commit = (next: (EggState | null)[]) => {
    eggsRef.current = next;
    setEggs(next);
  };
  const setSlot = (i: number, e: EggState | null) => commit(eggsRef.current.map((x, j) => (j === i ? e : x)));

  const later = (ms: number, fn: () => void) => {
    timersRef.current.push(setTimeout(fn, ms));
  };

  /** 新的一顆蛋（花色避開旁邊的蛋） */
  const makeEgg = (i: number, kind?: EggKind): EggState => {
    const others = eggsRef.current.filter((e, j): e is EggState => !!e && j !== i);
    const e = newEgg(roundRef.current++, {
      history: historyRef.current,
      sinceGold: sinceGoldRef.current,
      avoidStyles: others.filter((x) => x.kind === "plain").map((x) => x.style),
      inNest: others.map((x) => x.hatchling),
      unseen: HATCHLINGS.map((_, j) => j).filter((j) => !friendsRef.current.includes(j)),
      kind,
    });
    sinceGoldRef.current = nextSinceGold(sinceGoldRef.current, e.kind);
    return e;
  };

  // ---------- 草地上的小動物 ----------

  const frame = (now: number) => {
    const last = lastFrameRef.current;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    lastFrameRef.current = now;
    const list = walkersRef.current;
    const w = fieldWRef.current;
    let gone = false;
    for (const k of list) {
      stepWalker(k, dt);
      if (walkerGone(k)) gone = true;
      const els = walkerEls.current.get(k.id);
      if (!els?.outer || !els.inner) continue;
      els.outer.style.transform = `translate3d(${k.x * w}px, 0, 0)`;
      els.inner.style.transform = `translateY(${-hopHeight(k) * 55}%) scaleX(${k.dir === 1 ? -1 : 1}) rotate(${walkTilt(k)}deg)`;
    }
    if (gone) {
      walkersRef.current = list.filter((k) => !walkerGone(k));
      const keep = new Set(walkersRef.current.map((k) => k.id));
      setWalkers((v) => v.filter((x) => keep.has(x.id)));
    }
    if (walkersRef.current.length > 0) {
      rafRef.current = requestAnimationFrame(frame);
    } else {
      rafRef.current = null;
      lastFrameRef.current = 0;
    }
  };

  /** 每隻小動物的 DOM（子元素的 ref 會比外層先設好，所以兩邊都可能先建立） */
  const walkerSlot = (id: number) => {
    let slot = walkerEls.current.get(id);
    if (!slot) {
      slot = { outer: null, inner: null };
      walkerEls.current.set(id, slot);
    }
    return slot;
  };

  const ensureLoop = () => {
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(frame);
  };

  const addWalker = (hatchling: number, gold: boolean, x: number) => {
    const w = spawnWalker(walkerIdRef.current++, hatchling, gold, x);
    walkersRef.current = [...walkersRef.current, w];
    retireExtra(walkersRef.current);
    setWalkers((v) => [...v, { id: w.id, hatchling, gold, lane: w.lane }]);
    ensureLoop();
  };

  useEffect(() => {
    const field = fieldRef.current;
    HATCHLINGS.forEach((h) => h.sound && audioManager.preload(h.sound));
    const timers = timersRef;
    const slotTimers = slotTimersRef.current;
    const raf = rafRef;
    // 載入後才隨機挑蛋裡的動物（第一窩的種類固定）
    const id = setTimeout(() => {
      try {
        friendsRef.current = parseFriends(localStorage.getItem(FRIENDS_KEY));
      } catch {
        // 無痕模式讀不到就從零開始
      }
      setFriends(friendsRef.current);
      roundRef.current = 0;
      const first: EggState[] = [];
      for (let i = 0; i < NEST_SIZE; i++) {
        eggsRef.current = [...first, ...FIRST.slice(i)];
        first.push({ ...makeEgg(i, FIRST_KINDS[i]), style: FIRST[i].style });
      }
      commit(first);
    }, 0);
    const ro = new ResizeObserver(() => {
      if (field) fieldWRef.current = field.clientWidth;
    });
    if (field) {
      fieldWRef.current = field.clientWidth;
      ro.observe(field);
    }
    return () => {
      clearTimeout(id);
      ro.disconnect();
      timers.current.forEach(clearTimeout);
      slotTimers.forEach((t) => t && clearTimeout(t));
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, []);

  // 一陣子沒人碰，隨便一顆蛋自己動一下、啾一聲
  useEffect(() => {
    const id = setInterval(() => {
      if (document.hidden || performance.now() - lastTapRef.current < IDLE_MS) return;
      const waiting = eggsRef.current.flatMap((e, i) => (e && !e.hatched ? [i] : []));
      if (waiting.length === 0) return;
      const i = waiting[Math.floor(Math.random() * waiting.length)];
      eggEls.current[i]?.animate(TWITCH, {
        duration: 500,
        easing: "ease-in-out",
      });
      babySfx.peep();
    }, IDLE_MS);
    return () => clearInterval(id);
  }, []);

  // ---------- 叫聲 ----------

  const callHatchling = (h: Hatchling) => {
    if (h.kind === "dino") {
      dinoRoar(h.name as DinoKind);
      later(600, () => sayName(`${h.label}！`));
    } else if (h.sound && playCall(h.sound)) {
      later(900, () => sayName(`${h.label}！`));
    } else {
      sayName(`${h.label}！`);
    }
  };

  const eggCenter = (i: number) => {
    const r = eggEls.current[i]?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height * 0.4 } : null;
  };

  /** 第一次孵出來的動物：記到朋友簿裡，一顆星星飛過去，按鈕跳一下 */
  const meet = (hatchling: number, from: { x: number; y: number } | null) => {
    const next = addFriend(friendsRef.current, hatchling);
    if (next === friendsRef.current) return false;
    friendsRef.current = next;
    setFriends(next);
    try {
      localStorage.setItem(FRIENDS_KEY, formatFriends(next));
    } catch {
      // 存不了就只記這一次
    }
    const book = bookRef.current;
    const star = starRef.current;
    if (!book || !star || !from) return true;
    const r = book.getBoundingClientRect();
    const to = `translate(${r.left + r.width / 2 - 24}px, ${r.top + r.height / 2 - 24}px)`;
    star.animate(
      [
        { transform: `translate(${from.x - 24}px, ${from.y - 24}px) scale(0.2)`, opacity: 1 },
        { transform: `translate(${from.x - 24}px, ${from.y - 90}px) scale(1.5)`, opacity: 1, offset: 0.35 },
        { transform: `${to} scale(0.5) rotate(200deg)`, opacity: 1 },
      ],
      { duration: 900, easing: "ease-in-out" }
    ).onfinish = () => {
      book.animate([{ scale: "1" }, { scale: "1.3" }, { scale: "1" }], { duration: 360, easing: "ease-out" });
      babySfx.twinkle();
    };
    return true;
  };

  /** 孵出來的小動物跳到草地上，空的鳥巢等一下滾來新的蛋 */
  const scheduleJump = (i: number) => {
    const old = slotTimersRef.current[i];
    if (old) clearTimeout(old);
    slotTimersRef.current[i] = setTimeout(() => {
      slotTimersRef.current[i] = null;
      const e = eggsRef.current[i];
      if (!e) return;
      const slot = slotEls.current[i]?.getBoundingClientRect();
      const field = fieldRef.current?.getBoundingClientRect();
      const x = slot && field && field.width > 0 ? (slot.left + slot.width / 2 - field.left) / field.width : 0.5;
      addWalker(e.hatchling, e.kind === "gold", x);
      babySfx.boing();
      setSlot(i, null);
      slotTimersRef.current[i] = setTimeout(() => {
        slotTimersRef.current[i] = null;
        audioManager.whoosh();
        setSlot(i, makeEgg(i));
      }, NEXT_EGG_MS);
    }, SHOW_MS);
  };

  /** now：觸控事件的時間（e.timeStamp，跟 performance.now() 同一個時鐘） */
  const tapEgg = (i: number, now: number) => {
    const e = eggsRef.current[i];
    if (!e) return;
    lastTapRef.current = now;
    const result = tapResult(e);
    const h = HATCHLINGS[e.hatchling];

    if (result === "again") {
      // 剛孵出來時等蛋殼飛走的動畫跑完
      if (now - hatchedAtRef.current[i] < HATCH_LOCK_MS) return;
      callHatchling(h);
      chickEls.current[i]?.animate(HOP, { duration: 420, easing: "ease-out" });
      scheduleJump(i);
      return;
    }

    eggEls.current[i]?.animate(WOBBLE, { duration: 620, easing: "ease-out" });

    if (result === "crack") {
      babySfx.crack(e.cracks + 1);
      buzz("tap");
      if (e.kind === "gold") {
        babySfx.twinkle();
        const p = eggCenter(i);
        if (p) engineRef.current?.sparkle(p.x, p.y, 8);
      }
      setSlot(i, applyTap(e));
      return;
    }

    // 孵出來了
    hatchedAtRef.current[i] = now;
    historyRef.current = [...historyRef.current, e.hatchling];
    setSlot(i, applyTap(e));
    buzz("success");
    const p = eggCenter(i);
    setNote(meet(e.hatchling, p) ? `新朋友，${h.label}！` : `是${h.label}！`);
    if (e.kind === "gold") {
      babySfx.fanfare();
      babySfx.twinkle();
      if (p) {
        engineRef.current?.confetti(p.x, p.y, 40);
        engineRef.current?.sparkle(p.x, p.y, 20);
        later(350, () => engineRef.current?.confetti(window.innerWidth * 0.25, window.innerHeight * 0.3, 20));
        later(600, () => engineRef.current?.confetti(window.innerWidth * 0.75, window.innerHeight * 0.3, 20));
      }
    } else {
      audioManager.success();
      if (p) {
        engineRef.current?.confetti(p.x, p.y, 28);
        engineRef.current?.sparkle(p.x, p.y, 10);
      }
    }
    later(250, () => callHatchling(h));
    scheduleJump(i);
  };

  const pokeWalkerById = (id: number, e: React.PointerEvent) => {
    const w = walkersRef.current.find((k) => k.id === id);
    if (!w) return;
    lastTapRef.current = e.timeStamp;
    pokeWalker(w);
    callHatchling(HATCHLINGS[w.hatchling]);
    engineRef.current?.sparkle(e.clientX, e.clientY, w.gold ? 12 : 6);
  };

  /** 拍到空白的地方：離手指最近的蛋裂一下；蛋都孵出來了就叮一聲 */
  const tapBackground = (e: React.PointerEvent) => {
    const rects = eggEls.current.map((el) => el?.getBoundingClientRect());
    const i = nearestEgg(
      eggsRef.current,
      rects.map((r) => (r ? r.left + r.width / 2 : Infinity)),
      e.clientX,
      rects.map((r) => (r ? r.top + r.height / 2 : Infinity)),
      e.clientY
    );
    if (i >= 0) {
      tapEgg(i, e.timeStamp);
      return;
    }
    babySfx.plink(plinkRef.current++);
    engineRef.current?.sparkle(e.clientX, e.clientY, 6);
  };

  return (
    <>
      <div
        className="baby-layout select-none"
        style={{ background: "linear-gradient(#9FDBFF, #E1F5FE 55%)" }}
        onPointerDown={tapBackground}
        onContextMenu={(e) => e.preventDefault()}
      >
        <ParticleCanvas engineRef={engineRef} />

        {/* 背景：太陽、雲、遠近兩座山坡 */}
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          <span className="absolute right-[5%] top-[13%] landscape:top-[8%] w-16 h-16 rounded-full bg-[#FFE082] shadow-[0_0_40px_#FFE082]" />
          <span className="absolute left-[8%] landscape:left-[34%] top-[18%] landscape:top-[9%] w-20 h-7 rounded-full bg-white/85" />
          <span className="absolute left-[12%] landscape:left-[36%] top-[15.5%] landscape:top-[5%] w-10 h-9 rounded-full bg-white/85" />
          <span className="absolute -left-[30%] w-[130%] top-[38%] landscape:top-[52%] h-full rounded-[50%_50%_0_0/12%_12%_0_0] bg-[#B5DD94]" />
          <span className="absolute -right-[30%] w-[130%] top-[62%] landscape:top-[66%] h-full rounded-[50%_50%_0_0/12%_12%_0_0] bg-[#9FD07A]" />
        </div>

        <BabyBar title="敲敲蛋" note={note}>
          <BarButton
            ref={bookRef}
            label={`我的朋友，認識 ${friends.length} 個`}
            icon="book"
            tone="orange"
            badge={friends.length}
            onPress={() => {
              audioManager.pop();
              setShowFriends(true);
            }}
          />
        </BabyBar>

        <div className="relative min-h-0 flex flex-col">
          {/* 每一格整格都可以點，不用剛好點到蛋 */}
          <div className="hatch-yard">
            {eggs.map((egg, i) => {
              const h = egg ? HATCHLINGS[egg.hatchling] : null;
              return (
                <div
                  key={i}
                  ref={(el) => {
                    slotEls.current[i] = el;
                  }}
                  className="hatch-slot"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    tapEgg(i, e.timeStamp);
                  }}
                >
                  <div className="hatch-egg pointer-events-none">
                    {egg && h && (
                      <div key={egg.round} className="hatch-roll-in absolute inset-0">
                        <div
                          ref={(el) => {
                            eggEls.current[i] = el;
                          }}
                          className="absolute inset-0"
                          style={{ transformOrigin: "50% 90%" }}
                        >
                          {egg.kind === "gold" && (
                            <span
                              className="absolute -inset-[18%] rounded-full animate-pulse"
                              style={{ background: "radial-gradient(closest-side, #FFF59D, #FFF59D00)" }}
                            />
                          )}
                          {egg.hatched && (
                            <span
                              ref={(el) => {
                                chickEls.current[i] = el;
                              }}
                              className="absolute left-0 bottom-[30%] z-[1] w-full aspect-square"
                            >
                              <span className="hatch-rise absolute left-1/2 bottom-0 w-[104%] aspect-square">
                                <HatchlingArt h={h} size={120} />
                                {egg.kind === "gold" && <HatOverlay animal={h.name} kind="crown" />}
                              </span>
                            </span>
                          )}
                          {egg.cracks >= CRACKS_TO_HATCH && !egg.hatched && (
                            <EggEyes className="absolute inset-0 w-full h-full" />
                          )}
                          <EggHalf
                            style={eggStyle(egg)}
                            cracks={egg.cracks}
                            part="bottom"
                            className="absolute inset-0 z-[2] w-full h-full"
                          />
                          <EggHalf
                            style={eggStyle(egg)}
                            cracks={egg.cracks}
                            part="top"
                            className={`absolute inset-0 z-[3] w-full h-full ${
                              egg.hatched ? "hatch-fly" : egg.cracks >= CRACKS_TO_HATCH ? "hatch-lift" : ""
                            }`}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <Nest className="hatch-nest pointer-events-none" />
                </div>
              );
            })}
          </div>

          {/* 草地：孵出來的小動物走來走去，可以摸 */}
          <div ref={fieldRef} className="hatch-field">
            {walkers.map((v) => {
              const h = HATCHLINGS[v.hatchling];
              return (
                <span
                  key={v.id}
                  ref={(el) => {
                    if (el) walkerSlot(v.id).outer = el;
                    else walkerEls.current.delete(v.id);
                  }}
                  className="absolute left-0 w-0 h-0"
                  style={{
                    bottom: `calc(6px + var(--sab) + ${(1 - v.lane) * 38}%)`,
                    zIndex: 5 + Math.round(v.lane * 10),
                  }}
                >
                  <span
                    className="absolute bottom-0 left-0 -translate-x-1/2 animate-bounce-in aspect-square"
                    style={{ width: `calc(var(--walker) * ${0.85 + v.lane * 0.25})` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      pokeWalkerById(v.id, e);
                    }}
                  >
                    <span className="absolute inset-x-[18%] bottom-[-4%] h-[12%] rounded-full bg-black/15" />
                    <span
                      ref={(el) => {
                        if (el) walkerSlot(v.id).inner = el;
                      }}
                      className="absolute inset-0 [&>svg]:w-full [&>svg]:h-full"
                      style={{ transformOrigin: "50% 100%" }}
                    >
                      <HatchlingArt h={h} size={80} />
                      {v.gold && <HatOverlay animal={h.name} kind="crown" />}
                    </span>
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        <span ref={starRef} className="fixed left-0 top-0 z-50 opacity-0 pointer-events-none" aria-hidden>
          <Star size={48} />
        </span>
      </div>

      {showFriends && (
        <FriendSheet friends={friends} onCall={callHatchling} onClose={() => setShowFriends(false)} />
      )}
    </>
  );
}
