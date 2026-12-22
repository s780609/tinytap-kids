"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { Icon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import {
  ITEMS,
  SCENES,
  SCENE_IDS,
  SLOTS,
  fits,
  itemOf,
  nextScene,
  ready,
  toggle,
  wardrobe,
  wear,
  type ItemId,
  type Outfit,
  type SceneId,
  type SlotId,
} from "@/lib/sisters/dress";
import { PALS, palName, pick, type PalId, type Pt } from "@/lib/sisters/pals";
import { ItemIcon, Place, PlaceIcon, SLOT_ICON, wearOf } from "./DressArt";
import DragItem, { type Spot } from "./DragItem";
import PalArt, { PalBody, fromPal, toPal } from "./PalArt";
import { say, sisterSfx } from "./sisterSfx";

type Mode = "task" | "free";

const MODES = [
  { value: "task", label: "出門任務" },
  { value: "free", label: "自己搭配" },
] as const;

/** 衣服飛到身上的哪裡 */
const AT: Record<SlotId, Pt> = { head: { x: 100, y: 20 }, body: { x: 100, y: 164 }, extra: { x: 70, y: 150 } };
/** 不適合的先穿給你看多久 */
const TRY_MS = 1700;
const DONE_MS = 4000;

const FIRST_SCENE: SceneId = "rain";
const FIRST_CLOSET = wardrobe(FIRST_SCENE, () => 0.45);

/** 換衣服（快 4 歲）：看天氣和場合挑三樣；或是自己愛怎麼搭就怎麼搭 */
export default function DressGame() {
  const { settings } = useSettings();
  const [mode, setMode] = useState<Mode>("task");
  const palRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  // 出門任務
  const [scene, setScene] = useState<SceneId>(FIRST_SCENE);
  const recent = useRef<SceneId[]>([FIRST_SCENE]);
  const [pal, setPal] = useState<PalId>("rabbit");
  const [closet, setCloset] = useState<ItemId[]>(FIRST_CLOSET);
  const [outfit, setOutfit] = useState<Outfit>({});
  const outfitRef = useRef<Outfit>({});
  /** 正在試穿的不適合衣服 */
  const [trying, setTrying] = useState<ItemId | null>(null);
  const [done, setDone] = useState(false);
  const busy = useRef(false);

  // 自己搭配（切到任務再切回來還在）
  const [free, setFree] = useState<Outfit>({});
  const [freePal, setFreePal] = useState<PalId>("cat");
  const [freeScene, setFreeScene] = useState<SceneId>("party");
  const [tab, setTab] = useState<SlotId>("head");

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => say(SCENES[FIRST_SCENE].says), 500);
    return () => {
      clearTimeout(id);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };

  const dress = (o: Outfit) => {
    outfitRef.current = o;
    setOutfit(o);
  };

  const nextTask = () => {
    const s = nextScene(recent.current, Math.random);
    recent.current = [...recent.current, s].slice(-3);
    busy.current = false;
    setScene(s);
    setPal((p) => pick(PALS.filter((x) => x.id !== p), Math.random()).id);
    setCloset(wardrobe(s, Math.random));
    dress({});
    setTrying(null);
    setDone(false);
    say(SCENES[s].says);
  };

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    audioManager.pop();
    buzz();
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setTrying(null);
    setMode(m);
    if (m === "free") {
      say("愛怎麼穿，就怎麼穿");
      return;
    }
    busy.current = false;
    if (done) nextTask();
    else say(SCENES[scene].says);
  };

  /** 放在身上附近就穿，放回衣櫃就不算；只點一下也可以 */
  const target = (id: ItemId, at: Spot | null): Spot | null => {
    const el = palRef.current?.querySelector("svg.pal");
    if (!el || (mode === "task" && busy.current)) return null;
    if (at) {
      const p = toPal(el, at.x, at.y);
      if (p.x < -40 || p.x > 240 || p.y < -70 || p.y > 235) return null;
    }
    return fromPal(el, AT[itemOf(id).slot]);
  };

  const putOn = (id: ItemId) => {
    if (busy.current) return;
    sisterSfx.stick();
    buzz();
    if (!fits(scene, id)) {
      busy.current = true;
      setTrying(id);
      sisterSfx.notYet();
      say(`${itemOf(id).name}？${SCENES[scene].wrong}`);
      later(() => {
        setTrying(null);
        busy.current = false;
        audioManager.whoosh();
      }, TRY_MS);
      return;
    }
    const o = wear(outfitRef.current, id);
    dress(o);
    if (!ready(scene, o)) {
      sisterSfx.yum();
      say(`${itemOf(id).name}，剛剛好！`);
      return;
    }
    busy.current = true;
    setDone(true);
    babySfx.fanfare();
    buzz("success");
    later(() => say(SCENES[scene].done), 300);
    later(() => void audioManager.playFile("/sounds/feedback/clap.mp3"), 900);
    later(nextTask, DONE_MS);
  };

  const swapFree = (id: ItemId) => {
    sisterSfx.stick();
    buzz();
    setFree((o) => toggle(o, id));
  };

  const isFree = mode === "free";
  const who = isFree ? freePal : pal;
  const on = isFree ? free : trying ? wear(outfit, trying) : outfit;
  const list: ItemId[] = isFree ? ITEMS.filter((x) => x.slot === tab).map((x) => x.id) : closet;
  const place = isFree ? freeScene : scene;
  /** 自己搭配：按鈕上畫的就是按了會換成的 */
  const nextPal = PALS[(PALS.findIndex((p) => p.id === freePal) + 1) % PALS.length];
  const nextPlace = SCENE_IDS[(SCENE_IDS.indexOf(freeScene) + 1) % SCENE_IDS.length];

  return (
    <div className="clinic clinic-exam dress" data-well={(!isFree && done) || undefined} data-dark={place === "sleep" || undefined}>
      <Place id={place} />
      <header className="clinic-head">
        <Segmented label="玩法" options={MODES} value={mode} onChange={switchMode} tone="purple" />
        {!isFree && (
          <div className="dress-task">
            <h1 className="clinic-title" aria-live="polite">
              {SCENES[scene].title}
            </h1>
            <ul aria-label="要穿的東西">
              {SLOTS.map((s) => (
                <li key={s.id} data-on={outfit[s.id] ? true : undefined} aria-label={`${s.name}${outfit[s.id] ? "，穿好了" : ""}`}>
                  <ItemIcon id={outfit[s.id] ?? SLOT_ICON[s.id]} />
                  {outfit[s.id] && (
                    <span className="clinic-check">
                      <Icon name="check" size={16} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <div className="clinic-stage">
        <div ref={palRef} className="clinic-pal">
          <button
            type="button"
            key={trying ?? "ok"}
            className="clinic-body"
            data-oops={(!isFree && trying) || undefined}
            aria-label={`${palName(who)}${isFree ? "" : "，點一下再聽一次"}`}
            onClick={() => {
              if (isFree || done) {
                sisterSfx.giggle();
                buzz();
              } else say(SCENES[scene].says);
            }}
          >
            <PalArt
              id={who}
              mouth={!isFree && trying ? "sad" : done && !isFree ? "laugh" : "smile"}
              eyes={!isFree && trying ? "sad" : done && !isFree ? "happy" : "open"}
              wave={!isFree && done}
              wear={wearOf(on)}
            />
          </button>
          {!isFree && done && (
            <div className="feed-hearts" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <svg key={i} viewBox="0 0 24 24" style={{ left: `${12 + i * 18}%`, animationDelay: `${i * 0.12}s` }}>
                  <path d="M12 21C-2 12 3 3 8 3q3 0 4 3 1-3 4-3c5 0 10 9-4 18z" fill="#F0629B" />
                </svg>
              ))}
            </div>
          )}
        </div>
        {isFree && (
          <div className="dress-side">
            <button
              type="button"
              className="toy dress-swap"
              style={toneVars("white")}
              aria-label={`換成${nextPal.name}`}
              onClick={() => {
                setFreePal(nextPal.id);
                audioManager.pop();
                buzz();
                say(nextPal.name);
              }}
            >
              <svg viewBox="28 -18 144 156" aria-hidden>
                <PalBody id={nextPal.id} />
              </svg>
            </button>
            <button
              type="button"
              className="toy dress-swap"
              style={toneVars("white")}
              aria-label={`換地方：${SCENES[nextPlace].title}`}
              onClick={() => {
                setFreeScene(nextPlace);
                audioManager.pop();
                buzz();
                say(SCENES[nextPlace].title);
              }}
            >
              <PlaceIcon id={nextPlace} />
            </button>
          </div>
        )}
      </div>

      <div className="dress-closet">
        {isFree && (
          <div className="dress-tabs" role="tablist" aria-label="衣櫃">
            {SLOTS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={tab === s.id}
                aria-label={s.name}
                onClick={() => {
                  setTab(s.id);
                  audioManager.pop();
                }}
              >
                <ItemIcon id={SLOT_ICON[s.id]} />
              </button>
            ))}
          </div>
        )}
        <div className="clinic-tray" data-off={(!isFree && (done || trying !== null)) || undefined}>
          {list.map((id) => {
            const worn = on[itemOf(id).slot] === id;
            return (
              <DragItem
                key={`${isFree ? "f" : scene}${id}`}
                label={`${itemOf(id).name}${worn ? "，穿著" : ""}`}
                className={`clinic-tool dress-item ${worn ? (isFree ? "dress-worn" : "dress-gone") : ""}`}
                disabled={!isFree && worn}
                onGrab={() => say(itemOf(id).name)}
                onDrop={(at) => target(id, at)}
                onArrive={() => (isFree ? swapFree(id) : putOn(id))}
              >
                <ItemIcon id={id} />
              </DragItem>
            );
          })}
        </div>
      </div>
    </div>
  );
}
