"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { allowSound, babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { palName, type PalId } from "@/lib/sisters/pals";
import {
  CARS,
  CAR_IDS,
  DUCKS_AT,
  LAST,
  LEG,
  PLACES,
  TRAIN,
  TUNNEL_AT,
  TUNNEL_W,
  board,
  boost,
  depart,
  hook,
  hooked,
  newRide,
  newTrip,
  placeOf,
  seatNear,
  shoo,
  step,
  type CarId,
  type PlaceId,
  type Ride,
  type RideEvent,
  type Trip,
} from "@/lib/sisters/train";
import { buzz } from "@/lib/utils/haptics";
import { Animal } from "./BubbleArt";
import DragItem, { type Spot } from "./DragItem";
import PalArt from "./PalArt";
import { Confetti } from "./PartyArt";
import { say, sisterSfx } from "./sisterSfx";
import { Car, EmptySlot, Engine, Far, GoIcon, HornIcon, LOOK, Near, PlacePicture, Tunnel } from "./TrainArt";

/** 選地方 → 接車廂 → 開車 ⇄ 小站接人 → 到了 → 再選地方 */
type Phase = "place" | "hook" | "ride" | "stop" | "arrive";

const ARRIVE_MS = 8000;
/** 慢慢開了多久沒人按就提醒，最多兩次 */
const IDLE_S = 9;
const MAX_HINTS = 2;
const TILES = [0, 1, 2, 3];
const STOPS = Array.from({ length: LAST + 1 }, (_, i) => i);

const FIRST: Trip = { ...newTrip("sea", null, () => 0.4), cars: [] };

/** 開火車（一起玩）：姊姊接車廂、讓乘客上車，妹妹按大按鈕開車、按汽笛；不按也會慢慢開到下一站 */
export default function TrainGame() {
  const { settings } = useSettings();
  const [trip, setTrip] = useState(FIRST);
  const tripRef = useRef(FIRST);
  const [phase, setPhase] = useState<Phase>("place");
  const phaseRef = useRef<Phase>("place");
  const ride = useRef<Ride>(newRide());
  /** 現在停在第幾站（0 是起點） */
  const [stop, setStop] = useState(0);
  const stopRef = useRef(0);
  const [ducksGone, setDucksGone] = useState(false);
  const [happy, setHappy] = useState(false);
  const [toots, setToots] = useState(0);
  const [hops, setHops] = useState<Record<number, number>>({});
  /** 到站之後大家下車了 */
  const [off, setOff] = useState(false);
  const [first, setFirst] = useState(true);

  const stage = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLDivElement>(null);
  const near = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const train = useRef<HTMLDivElement>(null);
  const ducks = useRef<HTMLDivElement>(null);
  const tunnel = useRef<HTMLDivElement>(null);
  const platforms = useRef<(HTMLDivElement | null)[]>([]);
  const slots = useRef<(HTMLElement | null)[]>([]);
  const held = useRef(new Set<number>());
  /** 正在飛過去的車廂數、乘客要坐的位子 */
  const flying = useRef(0);
  const aims = useRef(new Map<PalId, number>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const idle = useRef({ s: 0, hints: 0 });

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const update = (t: Trip) => {
    tripRef.current = t;
    setTrip(t);
  };

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => phaseRef.current === "place" && say("坐火車囉！要去哪裡？"), 700);
    return () => {
      clearTimeout(id);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const start = () => {
    go("ride");
    depart(ride.current);
    sisterSfx.whistle();
    idle.current.s = 0;
  };

  const onRide = useEffectEvent((e: RideEvent) => {
    if (e === "ducks") say("有小鴨子！按汽笛，請牠們讓一讓");
    else if (e === "shoo") setDucksGone(true);
    else if (e === "tunnel") say("鑽山洞囉！");
    else if (e === "stop") {
      const n = ride.current.next - 1;
      stopRef.current = n;
      setStop(n);
      sisterSfx.puff();
      if (n < LAST) {
        go("stop");
        const who = tripRef.current.waiting[n - 1].map(palName).join("和");
        say(`到站了！請${who}上車`);
        return;
      }
      go("arrive");
      held.current.clear();
      babySfx.fanfare();
      say(placeOf(tripRef.current.place).cheer);
      later(() => {
        setOff(true);
        sisterSfx.giggle();
      }, 900);
      later(() => {
        go("place");
        setFirst(false);
        say("還要坐火車嗎？要去哪裡？");
      }, ARRIVE_MS);
    }
  });
  const onIdle = useEffectEvent(() => say("按住綠色的按鈕，火車跑快快"));

  // 位置直接寫到元素上，不經過 React
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let w = 0;
    let h = 0;
    let tile = 1;
    let chug = 0;
    let out = false;
    const shift = (el: HTMLElement | null, x: number, show = true) => {
      if (!el) return;
      el.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      el.style.visibility = show ? "visible" : "hidden";
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      const box = stage.current;
      if (!box) {
        w = 0;
        return;
      }
      if (box.clientWidth !== w || box.clientHeight !== h) {
        w = box.clientWidth;
        h = box.clientHeight;
        tile = near.current?.firstElementChild?.getBoundingClientRect().width || 1;
      }
      const r = ride.current;
      const e = step(r, dt, held.current.size > 0);
      if (e) onRide(e);
      const x = r.dist * w;
      shift(far.current, -((x * 0.1) % tile));
      shift(near.current, -((x * 0.45) % tile));
      shift(track.current, -(x % 48));
      platforms.current.forEach((el, i) => {
        const at = (i * LEG - r.dist) * w;
        shift(el, at, Math.abs(at) < w * 1.05);
      });
      const duckX = (DUCKS_AT - r.dist) * w;
      shift(ducks.current, duckX, Math.abs(duckX) < w * 1.2);
      const inTunnel = r.dist - TUNNEL_AT;
      shift(tunnel.current, (1 - inTunnel) * w, inTunnel > -0.05 && inTunnel < 1 + TUNNEL_W + 0.05);
      if (inTunnel < 0) out = false;
      else if (!out && inTunnel > TUNNEL_W + 0.15) {
        out = true;
        say("出來了！");
      }
      const t = train.current;
      if (t) {
        t.style.setProperty("--roll", `${((x / 14) * 57.3) % 360}deg`);
        t.toggleAttribute("data-moving", r.v > 0.03);
        // 鴨子在前面：畫面往後讓一點，火車頭前面才有位置
        t.toggleAttribute("data-back", r.ducks !== "gone" && duckX > -1 && duckX < w * 0.9);
      }
      const n = Math.floor(r.dist / 0.09);
      if (n !== chug) {
        chug = n;
        if (r.moving) sisterSfx.chug();
      }
      const idling = r.moving && r.ducks !== "here" && held.current.size === 0 && r.boost === 0;
      idle.current.s = idling ? idle.current.s + dt : 0;
      if (idle.current.s > IDLE_S && idle.current.hints < MAX_HINTS) {
        idle.current = { s: 0, hints: idle.current.hints + 1 };
        onIdle();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const choose = (id: PlaceId) => {
    if (phaseRef.current !== "place") return;
    ride.current = newRide();
    stopRef.current = 0;
    flying.current = 0;
    aims.current.clear();
    held.current.clear();
    setStop(0);
    setOff(false);
    setDucksGone(false);
    setHops({});
    update(newTrip(id, tripRef.current, Math.random));
    go("hook");
    babySfx.bubblePop();
    buzz();
    say(`去${placeOf(id).name}！先把車廂接起來`);
  };

  const inStage = (at: Spot) => {
    const b = stage.current?.getBoundingClientRect();
    return !!b && at.x >= b.left && at.x <= b.right && at.y >= b.top && at.y <= b.bottom;
  };
  const middle = (el: HTMLElement | null | undefined): Spot | null => {
    const b = el?.getBoundingClientRect();
    return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
  };

  /** 車廂：放到火車那邊或點一下，接到最後面 */
  const dropCar = (at: Spot | null): Spot | null => {
    const slot = tripRef.current.cars.length + flying.current;
    if (phaseRef.current !== "hook" || slot >= TRAIN || (at && !inStage(at))) return null;
    const to = middle(slots.current[slot]);
    if (to) flying.current += 1;
    return to;
  };
  const landCar = (id: CarId) => {
    flying.current = Math.max(0, flying.current - 1);
    const t = hook(tripRef.current, id);
    if (t === tripRef.current) return;
    update(t);
    sisterSfx.clank();
    buzz();
    if (!hooked(t)) return;
    later(() => say("火車接好了！出發！"), 500);
    later(start, 1900);
  };

  const seated = (t: Trip, pal: PalId) => {
    if (t === tripRef.current) return;
    update(t);
    sisterSfx.drop("soft");
    buzz();
    hop(t.riders.indexOf(pal));
    if (t.waiting[stopRef.current - 1].length > 0) return;
    later(() => say("坐好了，出發！"), 500);
    later(start, 1700);
  };
  const dropPal = (pal: PalId, at: Spot | null): Spot | null => {
    if (phaseRef.current !== "stop" || (at && !inStage(at))) return null;
    let want = 0;
    if (at) {
      const xs = slots.current.map((el) => Math.abs((middle(el)?.x ?? Infinity) - at.x));
      want = xs.indexOf(Math.min(...xs));
      // 還放在月台上就不算
      const b = platforms.current[stopRef.current]?.getBoundingClientRect();
      if (b && at.y > b.top + b.height * 0.45) return null;
    }
    const seat = seatNear(tripRef.current, want, [...aims.current.values()]);
    const to = middle(slots.current[seat]);
    if (to) aims.current.set(pal, seat);
    return to;
  };
  const landPal = (pal: PalId) => {
    const seat = aims.current.get(pal) ?? 0;
    aims.current.delete(pal);
    seated(board(tripRef.current, stopRef.current - 1, pal, seat), pal);
  };
  /** 停站時按大按鈕：乘客自己跳上車 */
  const hurry = () => {
    const t = tripRef.current;
    const pal = t.waiting[stopRef.current - 1]?.find((p) => !aims.current.has(p));
    if (!pal) return;
    seated(board(t, stopRef.current - 1, pal, seatNear(t, 0, [...aims.current.values()])), pal);
  };

  const hop = (i: number) => setHops((x) => ({ ...x, [i]: (x[i] ?? 0) + 1 }));
  const touchCar = (i: number) => {
    const pal = tripRef.current.riders[i];
    if (!allowSound(`car${i}`, 300)) return;
    hop(i);
    buzz();
    if (pal) {
      sisterSfx.giggle();
      say(palName(pal));
    } else sisterSfx.clank();
  };

  const pressGo = (id: number) => {
    held.current.add(id);
    buzz();
    idle.current.s = 0;
    if (phaseRef.current === "stop") hurry();
    else {
      boost(ride.current);
      sisterSfx.chug();
    }
  };
  const letGo = (id: number) => held.current.delete(id);
  const toot = () => {
    if (!allowSound("toot", 220)) return;
    sisterSfx.whistle();
    buzz();
    setToots((n) => n + 1);
    setHappy(true);
    later(() => setHappy(false), 900);
    if (phaseRef.current === "stop") hurry();
    else if (shoo(ride.current)) {
      setDucksGone(true);
      say("謝謝小鴨子！");
    }
  };

  const look = LOOK[trip.place];

  if (phase === "place")
    return (
      <div className="train-pick" onContextMenu={(e) => e.preventDefault()}>
        <h1>{first ? "坐火車，去哪裡？" : "還要去哪裡？"}</h1>
        <div>
          {PLACES.map((p) => (
            <button key={p.id} type="button" onClick={() => choose(p.id)}>
              <PlacePicture id={p.id} />
              <b>{p.name}</b>
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div className="train" data-phase={phase} style={{ background: look.sky, "--ground": look.ground } as React.CSSProperties} onContextMenu={(e) => e.preventDefault()}>
      <h1 className="sr-only">開火車</h1>
      <div ref={stage} className="train-stage">
        <div ref={far} className="train-tiles">
          {TILES.map((i) => (
            <Far key={i} place={trip.place} />
          ))}
        </div>
        <div ref={near} className="train-tiles">
          {TILES.map((i) => (
            <Near key={i} place={trip.place} />
          ))}
        </div>
        <div className="train-ground" />
        <div className="train-track">
          <div ref={track} />
        </div>

        <div ref={train} className="train-set">
          <div className="train-engine">
            <Engine driver={trip.driver} happy={happy || phase === "arrive"} />
            <span className="train-smoke" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            {toots > 0 && <span key={toots} className="train-toot" aria-hidden />}
          </div>
          {Array.from({ length: TRAIN }, (_, i) => {
            const car = trip.cars[i];
            return (
              <button
                key={i}
                ref={(el) => {
                  slots.current[i] = el;
                }}
                type="button"
                className="train-car"
                disabled={!car}
                aria-label={car ? CARS[car] : "空位"}
                onPointerDown={() => touchCar(i)}
                onClick={(e) => e.detail === 0 && touchCar(i)}
              >
                {car ? (
                  <span key={hops[i] ?? 0} className={hops[i] ? "train-hop" : "train-new"}>
                    <Car id={car} rider={off ? null : trip.riders[i]} happy={happy || phase === "arrive"} />
                  </span>
                ) : (
                  <EmptySlot />
                )}
              </button>
            );
          })}
        </div>

        <div ref={tunnel} className="train-tunnel">
          <Tunnel place={trip.place} />
        </div>
        <div ref={ducks} className="train-ducks" data-gone={ducksGone || undefined} aria-hidden>
          <div>
            <Animal name="duck" />
            <Animal name="duck" />
            <Animal name="duck" />
          </div>
        </div>

        {STOPS.map((n) => (
          <div
            key={n}
            ref={(el) => {
              platforms.current[n] = el;
            }}
            className="train-platform"
            data-last={n === LAST || undefined}
          >
            {(trip.waiting[n - 1] ?? []).map((pal) => (
              <DragItem
                key={pal}
                label={palName(pal)}
                className="train-pal"
                disabled={phase !== "stop" || stop !== n}
                onGrab={() => say(palName(pal))}
                onDrop={(at) => dropPal(pal, at)}
                onArrive={() => landPal(pal)}
              >
                <PalArt id={pal} wave />
              </DragItem>
            ))}
            {n === LAST && (
              <>
                <span className="train-sign">
                  <PlacePicture id={trip.place} />
                </span>
                {off &&
                  trip.riders.map(
                    (pal, i) =>
                      pal && (
                        <span key={pal} className="train-pal train-happy" style={{ "--i": i } as React.CSSProperties}>
                          <PalArt id={pal} mouth="laugh" eyes="happy" wave />
                        </span>
                      )
                  )}
              </>
            )}
          </div>
        ))}
        {phase === "arrive" && <Confetti />}
      </div>

      {phase === "hook" ? (
        <div className="clinic-tray train-tray">
          {CAR_IDS.map((id) =>
            trip.cars.includes(id) ? (
              <span key={id} className="train-pickcar" />
            ) : (
              <DragItem key={id} label={CARS[id]} className="train-pickcar" onGrab={() => say(CARS[id])} onDrop={dropCar} onArrive={() => landCar(id)}>
                <Car id={id} link={false} />
              </DragItem>
            )
          )}
        </div>
      ) : (
        <div className="clinic-tray train-tray" data-drive>
          <button type="button" className="train-button" aria-label="汽笛" onPointerDown={toot} onClick={(e) => e.detail === 0 && toot()}>
            <HornIcon />
          </button>
          <button
            type="button"
            className="train-button"
            aria-label="開火車"
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // 指標已失效時略過
              }
              pressGo(e.pointerId);
            }}
            onPointerUp={(e) => letGo(e.pointerId)}
            onPointerCancel={(e) => letGo(e.pointerId)}
            onLostPointerCapture={(e) => letGo(e.pointerId)}
            onClick={(e) => {
              if (e.detail !== 0) return;
              pressGo(-1);
              letGo(-1);
            }}
          >
            <GoIcon />
          </button>
        </div>
      )}
    </div>
  );
}
