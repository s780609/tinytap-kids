"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { SHADOW_IDS, allFound, find, infoOf, newRound, shadowAt, type Circle, type ShadowId, type ShadowRound } from "@/lib/sisters/shadow";
import { buzz } from "@/lib/utils/haptics";
import DragItem, { type Spot } from "./DragItem";
import { Confetti } from "./PartyArt";
import { Curtains, Meadow, ShadowThing } from "./ShadowArt";
import { say, sisterSfx } from "./sisterSfx";
import { useAnimalCalls } from "./useAnimalCalls";

const ANIMALS = SHADOW_IDS.filter((id) => infoOf(id).kind === "animal");
/** 全部找到之後開燈多久 */
const LIT_MS = 4200;
/** 太久沒動就提示一次，每關最多三次 */
const IDLE_MS = 9000;
const MAX_HINTS = 3;
/** 錯幾次就讓對的影子亮起來 */
const HELP_AFTER = 2;

/** 第一關固定，伺服器和瀏覽器畫出來才會一樣 */
const FIRST: ShadowRound = newRound(null, () => 0.37);

const intro = (r: ShadowRound) =>
  r.mode === "guess" ? `猜猜看，誰躲在布後面？牠的${infoOf(r.shadows[0]).clue}` : r.n === 0 ? "這是誰的影子？放到影子上面" : "這些是誰的影子？";

/** 找影子（快 4 歲）：放錯只會說不是，沒有時間限制 */
export default function ShadowGame() {
  const { settings } = useSettings();
  const call = useAnimalCalls(ANIMALS);
  const [round, setRound] = useState(FIRST);
  const roundRef = useRef(FIRST);
  const [lit, setLit] = useState(false);
  const litRef = useRef(false);
  /** 先點東西再點影子：現在點了哪一個 */
  const [picked, setPicked] = useState<ShadowId | null>(null);
  const [oops, setOops] = useState<{ id: ShadowId; n: number } | null>(null);
  const [help, setHelp] = useState<ShadowId | null>(null);
  const wrongs = useRef(0);
  const hints = useRef(0);
  const holes = useRef(new Map<ShadowId, HTMLElement>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  /** 提示下一個還沒找到的 */
  const hint = () => {
    const r = roundRef.current;
    const id = r.shadows.find((x) => !r.found.includes(x));
    if (!id || litRef.current || hints.current >= MAX_HINTS) return;
    hints.current += 1;
    if (r.mode === "guess") say(`牠的${infoOf(id).clue}，是誰呢？`);
    else {
      setHelp(id);
      say(`${infoOf(id).name}的影子在哪裡？`);
    }
    wake();
  };
  const wake = () => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(hint, IDLE_MS);
  };

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => {
      say(intro(FIRST));
      wake();
    }, 700);
    return () => {
      clearTimeout(id);
      if (idle.current) clearTimeout(idle.current);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
    // 只在進來時說一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nextRound = () => {
    const r = newRound(roundRef.current, Math.random);
    roundRef.current = r;
    litRef.current = false;
    wrongs.current = 0;
    hints.current = 0;
    setRound(r);
    setLit(false);
    setPicked(null);
    setHelp(null);
    setOops(null);
    sisterSfx.click();
    later(() => say(intro(r)), 500);
    wake();
  };

  const lightUp = (r: ShadowRound) => {
    litRef.current = true;
    if (idle.current) clearTimeout(idle.current);
    later(() => {
      setLit(true);
      sisterSfx.click();
      babySfx.fanfare();
      if (r.mode === "match") say("全部找到了！開燈！");
      r.shadows
        .filter((id) => infoOf(id).kind === "animal")
        .slice(0, r.mode === "guess" ? 0 : 4)
        .forEach((id, i) => later(() => call(id), 1300 + i * 500));
    }, 900);
    later(nextRound, 900 + LIT_MS);
  };

  const right = (id: ShadowId) => {
    const r = find(roundRef.current, id);
    if (r === roundRef.current) return;
    roundRef.current = r;
    setRound(r);
    wrongs.current = 0;
    setHelp(null);
    setPicked(null);
    setOops(null);
    sisterSfx.yum();
    buzz("success");
    if (r.mode === "guess") {
      call(id);
      later(() => say(`猜對了，是${infoOf(id).name}！`), 1000);
    } else say(`對了，${infoOf(id).name}！`);
    if (allFound(r)) lightUp(r);
    else wake();
  };

  const wrong = (item: ShadowId, on: ShadowId) => {
    wrongs.current += 1;
    setOops((o) => ({ id: on, n: (o?.n ?? 0) + 1 }));
    setPicked(null);
    sisterSfx.notYet();
    const name = infoOf(item).name;
    if (roundRef.current.mode === "guess") say(`不是${name}喔！躲起來的動物，${infoOf(on).clue}`);
    else say(`這不是${name}的影子`);
    if (wrongs.current >= HELP_AFTER) setHelp(item);
    wake();
  };

  const circles = (): Circle[] =>
    roundRef.current.shadows
      .filter((id) => !roundRef.current.found.includes(id))
      .flatMap((id) => {
        const b = holes.current.get(id)?.getBoundingClientRect();
        return b ? [{ id, x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.min(b.width, b.height) / 2 }] : [];
      });

  const drop = (item: ShadowId, at: Spot | null): Spot | null => {
    if (litRef.current) return null;
    const list = circles();
    if (!at) {
      // 猜猜看只有一個影子，點一下就是回答
      if (roundRef.current.mode !== "guess") {
        setPicked(item);
        return null;
      }
      at = list[0] ?? null;
    }
    const on = at && shadowAt(list, item, at.x, at.y);
    if (!on) return null;
    if (on === item) return list.find((c) => c.id === on) ?? null;
    wrong(item, on);
    return null;
  };

  /** 點影子：手上有點好的東西就放上去，沒有就問是誰 */
  const touchHole = (id: ShadowId) => {
    const r = roundRef.current;
    if (litRef.current || r.found.includes(id)) {
      if (r.found.includes(id)) {
        say(infoOf(id).name);
        if (infoOf(id).kind === "animal") call(id);
      }
      return;
    }
    if (r.mode === "guess") say(`牠的${infoOf(id).clue}`);
    else if (picked === id) right(id);
    else if (picked) wrong(picked, id);
    else say("這是誰的影子？");
    wake();
  };

  const guess = round.mode === "guess";
  return (
    <div className="clinic clinic-exam shadow" data-lit={lit || undefined} data-mode={round.mode} onContextMenu={(e) => e.preventDefault()}>
      <div className="shadow-wall" aria-hidden />
      <div className="clinic-head">
        <h1 className="clinic-title">{guess ? "猜猜看是誰" : "找影子"}</h1>
      </div>

      <div className="clinic-stage">
        <div key={round.n} className="shadow-board" data-n={round.shadows.length}>
          {round.shadows.map((id, i) => {
            const got = round.found.includes(id);
            return (
              <button
                key={id}
                ref={(el) => {
                  if (el) holes.current.set(id, el);
                  else holes.current.delete(id);
                }}
                type="button"
                className="shadow-hole"
                data-got={got || undefined}
                data-help={(help === id && !got) || undefined}
                aria-label={got ? infoOf(id).name : "影子"}
                onPointerDown={() => touchHole(id)}
                onClick={(e) => e.detail === 0 && touchHole(id)}
                style={{ "--i": i } as React.CSSProperties}
              >
                {guess && <Meadow />}
                {guess && <span className="shadow-cloth" />}
                <span key={oops?.id === id ? oops.n : 0} className={oops?.id === id ? "shadow-pic shadow-oops" : "shadow-pic"}>
                  <span className="shadow-ink">
                    <ShadowThing id={id} />
                  </span>
                </span>
                {guess && <Curtains />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="clinic-tray shadow-tray" data-n={round.items.length}>
        {round.items.map((id) =>
          round.found.includes(id) ? (
            <span key={`${round.n}-${id}`} className="shadow-item" />
          ) : (
            <DragItem
              key={`${round.n}-${id}`}
              label={infoOf(id).name}
              className={picked === id ? "shadow-item shadow-picked" : "shadow-item"}
              disabled={lit}
              onGrab={() => {
                say(infoOf(id).name);
                wake();
              }}
              onDrop={(at) => drop(id, at)}
              onArrive={() => right(id)}
            >
              <ShadowThing id={id} />
            </DragItem>
          )
        )}
      </div>
      {lit && <Confetti />}
    </div>
  );
}
