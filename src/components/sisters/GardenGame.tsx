"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { allowSound, babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { createStore } from "@/lib/utils/localStore";
import {
  BIG,
  BLOOM,
  GARDEN_KEY,
  SEEDS,
  blooming,
  cut,
  dayOf,
  flowerName,
  give,
  guest,
  isSecret,
  newGarden,
  parseGarden,
  pour,
  seedName,
  sow,
  thirsty,
  vaseFull,
  wakeUp,
  type Garden,
  type SeedId,
} from "@/lib/sisters/garden";
import { palName, type PalId, type Pt } from "@/lib/sisters/pals";
import DragItem, { type Spot } from "./DragItem";
import { Drop, GardenBack, PlotArt, Scissors, SeedPacket, Vase, WateringCan } from "./GardenArt";
import PalArt from "./PalArt";
import { say, sisterSfx } from "./sisterSfx";

const gardenStore = createStore<Garden>(GARDEN_KEY, parseGarden, newGarden());

const TICK_MS = 120;
/** 按著澆、點一下，各澆多少（按著大約一秒多長大一次） */
const POUR = 0.1;
const TAP_POUR = 0.25;
/** 長大一次之後停一下，看得到變化 */
const REST_MS = 900;
const GUEST_MS = 4200;
const MAX_FINGERS = 4;
/** 開好的花摸了會唱歌，每個洞一個音 */
const NOTES = [72, 74, 76, 79, 81, 84];

/** 一起種花：姊姊挑種子、剪花，妹妹摸哪裡就澆哪裡；花園會存起來，隔天再長大一點 */
export default function GardenGame() {
  const { settings } = useSettings();
  const garden = useSyncExternalStore(gardenStore.subscribe, gardenStore.get, gardenStore.getServer);
  const plotEls = useRef<(HTMLButtonElement | null)[]>([]);
  const trayRef = useRef<HTMLDivElement>(null);
  /** 飛過去的種子、剪刀要落在哪一格 */
  const aims = useRef(new Map<string, number>());
  /** 剛長大，先不收水 */
  const resting = useRef(new Set<number>());
  const fingers = useRef(new Map<number, Pt & { plot: number }>());
  const cans = useRef(new Map<number, HTMLDivElement>());
  const [touches, setTouches] = useState<number[]>([]);
  /** 每一格被摸了幾次（換 key 重播搖晃） */
  const [bumps, setBumps] = useState<Record<number, number>>({});
  const [visitor, setVisitor] = useState<PalId | null>(null);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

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

  // 打開（或隔天從背景回來）時，看看是不是新的一天
  useEffect(() => {
    const all = timers.current;
    const open = () => {
      if (document.visibilityState !== "visible") return;
      const before = gardenStore.get();
      const today = dayOf(new Date());
      if (before.day === today) return;
      gardenStore.update((g) => wakeUp(g, today));
      if (before.day && before.plots.some(Boolean)) {
        later(() => {
          babySfx.twinkle();
          say("早安！花園長大了！");
        }, 600);
      }
    };
    const g = gardenStore.get();
    const same = g.day === dayOf(new Date());
    if (!g.plots.some(Boolean)) later(() => say("挑一顆種子，種下去"), 600);
    else if (same) later(() => say(g.plots.some(thirsty) ? "幫花花澆澆水" : "花都開了，好漂亮！"), 600);
    // 上次送花送到一半就離開了
    if (vaseFull(g)) later(() => gardenStore.update(give), 1500);
    open();
    document.addEventListener("visibilitychange", open);
    return () => {
      document.removeEventListener("visibilitychange", open);
      if (ticker.current) clearInterval(ticker.current);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const bump = (i: number) => setBumps((b) => ({ ...b, [i]: (b[i] ?? 0) + 1 }));

  const plotAt = (x: number, y: number): number =>
    plotEls.current.findIndex((el) => {
      const r = el?.getBoundingClientRect();
      return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });

  // ---------- 澆水 ----------

  const water = (i: number, amount: number) => {
    const before = gardenStore.get();
    const p = before.plots[i];
    if (!thirsty(p) || resting.current.has(i)) return;
    gardenStore.update((g) => pour(g, i, amount));
    const now = gardenStore.get().plots[i];
    if (!now || now.stage === p.stage) return;
    resting.current.add(i);
    later(() => resting.current.delete(i), REST_MS);
    buzz("success");
    if (now.stage < BLOOM) {
      babySfx.boing();
      say(now.stage === 1 ? "發芽了！" : "長花苞了！");
      return;
    }
    babySfx.twinkle();
    say(`${isSecret(now.flower) ? "哇！是" : ""}${flowerName(now.flower)}${isSecret(now.flower) ? "！" : "開花了！"}`);
  };

  /** 手指剛碰到這一格 */
  const touch = (i: number) => {
    const p = gardenStore.get().plots[i];
    if (i < 0) return;
    if (blooming(p)) {
      sisterSfx.chime(NOTES[i], 0.4);
      buzz();
      bump(i);
    } else if (p) {
      water(i, TAP_POUR);
    } else if (allowSound("emptyPlot", 4000)) {
      say("挑一顆種子，種下去");
    }
  };

  /** 按著就一直澆；最後一根手指放開才停 */
  const startPouring = () => {
    if (ticker.current) return;
    ticker.current = setInterval(() => {
      sisterSfx.shower();
      for (const f of fingers.current.values()) if (f.plot >= 0) water(f.plot, POUR);
    }, TICK_MS);
  };
  const stopPouring = () => {
    if (ticker.current) clearInterval(ticker.current);
    ticker.current = null;
  };

  const placeCan = (id: number) => {
    const el = cans.current.get(id);
    const f = fingers.current.get(id);
    if (!el || !f) return;
    // 右半邊把水壺翻過來，才不會跑出畫面
    const flip = f.x > window.innerWidth * 0.55 ? -1 : 1;
    el.style.transform = `translate(${f.x}px, ${f.y}px) scaleX(${flip})`;
  };
  const down = (e: React.PointerEvent) => {
    if (fingers.current.size >= MAX_FINGERS) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
    const plot = plotAt(e.clientX, e.clientY);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, plot });
    setTouches([...fingers.current.keys()]);
    sisterSfx.shower();
    startPouring();
    touch(plot);
  };
  const move = (e: React.PointerEvent) => {
    const f = fingers.current.get(e.pointerId);
    if (!f) return;
    const plot = plotAt(e.clientX, e.clientY);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, plot });
    placeCan(e.pointerId);
    // 滑過開好的花會一朵一朵唱歌
    if (plot !== f.plot && plot >= 0 && blooming(gardenStore.get().plots[plot])) touch(plot);
  };
  const up = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    setTouches([...fingers.current.keys()]);
    if (fingers.current.size === 0) stopPouring();
  };

  // ---------- 種子和剪刀 ----------

  const nearest = (at: Spot | null, ok: (i: number) => boolean): number => {
    let best = -1;
    let far = Infinity;
    plotEls.current.forEach((el, i) => {
      const r = el?.getBoundingClientRect();
      if (!r || !ok(i)) return;
      const d = at ? Math.hypot(at.x - r.left - r.width / 2, at.y - r.top - r.height / 2) : i;
      if (d < far) {
        far = d;
        best = i;
      }
    });
    return best;
  };
  const spotOf = (i: number, down: number): Spot | null => {
    const r = plotEls.current[i]?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height * down } : null;
  };
  const backInTray = (at: Spot | null) => {
    const r = trayRef.current?.getBoundingClientRect();
    return !!at && !!r && at.x > r.left && at.x < r.right && at.y > r.top && at.y < r.bottom;
  };

  const aimSeed = (id: SeedId, at: Spot | null): Spot | null => {
    if (backInTray(at)) return null;
    const { plots } = gardenStore.get();
    const taken = new Set(aims.current.values());
    const i = nearest(at, (k) => plots[k] === null && !taken.has(k));
    if (i < 0) {
      sisterSfx.notYet();
      say(plots.some(blooming) ? "種滿了，用剪刀剪一朵花" : "種滿了，幫花花澆水吧");
      return null;
    }
    aims.current.set(id, i);
    return spotOf(i, 0.85);
  };
  const plant = (id: SeedId) => {
    const i = aims.current.get(id);
    aims.current.delete(id);
    if (i === undefined) return;
    gardenStore.update((g) => sow(g, i, id, Math.random));
    setBumps((b) => ({ ...b, [i]: 0 }));
    sisterSfx.drop("soft");
    buzz();
  };

  const aimCut = (at: Spot | null): Spot | null => {
    const { plots } = gardenStore.get();
    if (backInTray(at) || vaseFull(gardenStore.get())) return null;
    const some = plots.some(blooming);
    // 只點一下剪刀：全部種滿了才幫忙剪，免得妹妹一直點把花剪光
    if (!some || (!at && plots.some((p) => p === null))) {
      sisterSfx.notYet();
      say(some ? "把剪刀拿到花上面" : "開花了才能剪喔");
      return null;
    }
    const i = nearest(at, (k) => blooming(plots[k]));
    aims.current.set("cut", i);
    return spotOf(i, 0.5);
  };
  const snip = () => {
    const i = aims.current.get("cut");
    aims.current.delete("cut");
    if (i === undefined) return;
    const before = gardenStore.get();
    gardenStore.update((g) => cut(g, i));
    const now = gardenStore.get();
    if (now === before || now.vase.length === before.vase.length) return;
    sisterSfx.snip();
    buzz();
    if (!vaseFull(now)) {
      say(flowerName(now.vase[now.vase.length - 1]));
      return;
    }
    // 滿滿一瓶：動物來拿
    const pal = guest(now);
    say("好漂亮的一束花！");
    later(() => {
      setVisitor(pal);
      babySfx.fanfare();
    }, 1300);
    later(() => say(`${palName(pal)}說，謝謝你們！`), 2300);
    later(() => {
      gardenStore.update(give);
      setVisitor(null);
    }, 1300 + GUEST_MS);
  };

  const untouched = garden.plots.every((p) => p === null);

  return (
    <div className="clinic clinic-exam garden" onContextMenu={(e) => e.preventDefault()}>
      <GardenBack />
      <h1 className="sr-only">一起種花</h1>
      <div className="garden-vase" role="img" aria-label={`花瓶裡有 ${garden.vase.length} 朵花`}>
        <Vase flowers={visitor ? [] : garden.vase} />
      </div>

      <div className="garden-field" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
        {garden.plots.map((p, i) => (
          <button
            key={i}
            ref={(el) => {
              plotEls.current[i] = el;
            }}
            type="button"
            className="garden-plot"
            data-stage={p?.stage ?? "none"}
            aria-label={
              p === null ? "空的洞" : p.stage === 0 ? "種子，要澆水" : p.stage < BLOOM ? "還在長大，要澆水" : `${p.stage === BIG ? "大大的" : ""}${flowerName(p.flower)}`
            }
            onClick={(e) => e.detail === 0 && touch(i)}
          >
            <svg key={bumps[i] ?? 0} className={bumps[i] ? "garden-bump" : undefined} viewBox="0 0 100 130" aria-hidden>
              <PlotArt plant={p} spot={i} />
            </svg>
            {thirsty(p) && (
              <span className="garden-thirst" style={{ animationDelay: `${-i * 0.3}s` }}>
                <Drop />
              </span>
            )}
          </button>
        ))}
        {visitor && (
          <div className="garden-guest" role="status" aria-label={`${palName(visitor)}說謝謝`}>
            <PalArt id={visitor} mouth="laugh" eyes="happy" wave />
            <Vase flowers={garden.vase} />
          </div>
        )}
      </div>

      <div ref={trayRef} className="clinic-tray garden-tray">
        {SEEDS.map((id) => (
          <DragItem
            key={id}
            label={seedName(id)}
            className={`clinic-tool ${untouched ? "clinic-tool-next" : ""}`}
            onGrab={() => say(seedName(id))}
            onDrop={(at) => aimSeed(id, at)}
            onArrive={() => plant(id)}
          >
            <SeedPacket id={id} />
          </DragItem>
        ))}
        <DragItem label="剪刀" className="clinic-tool" onDrop={aimCut} onArrive={snip}>
          <Scissors />
        </DragItem>
      </div>

      {touches.map((id) => (
        <div
          key={id}
          ref={(el) => {
            if (!el) {
              cans.current.delete(id);
              return;
            }
            cans.current.set(id, el);
            placeCan(id);
          }}
          className="bath-finger"
          aria-hidden
        >
          <div className="garden-can">
            <WateringCan />
            <span className="garden-water">
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} style={{ left: `${i * 22}%`, animationDelay: `${-((i * 3) % 5) * 0.09}s` }} />
              ))}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
