"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { Icon } from "@/components/ui/icons";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import {
  CASES,
  GERMS,
  STEP_SAYS,
  TOOLS,
  WOUNDS,
  advance,
  currentStep,
  nextPatient,
  startExam,
  targetsOf,
  tryTool,
  waitingRoom,
  type Exam,
  type Patient,
  type StepId,
} from "@/lib/sisters/clinic";
import { palName, type Pt } from "@/lib/sisters/pals";
import { BANDAIDS, BandaidIcon, BandaidOn, GermArt, SymptomArt, ToolIcon, ToolOn, Wound } from "./ClinicArt";
import DragItem, { type Spot } from "./DragItem";
import PalArt, { fromPal, toPal, type Mouth } from "./PalArt";
import { say, sisterSfx } from "./sisterSfx";

/** 一開始固定這三位（伺服器先畫好的畫面才會一樣） */
const FIRST_ROOM = waitingRoom(() => 0);
const DONE_MS = 3600;
const BEAT_MS = 700;
const BEATS = 4;
/** 棉花棒擦過離傷口多近算擦到 */
const WIPE = 26;
/** 細菌在放大鏡裡的位置（%） */
const GERM_AT = [
  [27, 30],
  [66, 22],
  [48, 52],
  [22, 70],
  [73, 66],
];

type Using = { tool: StepId; at: Pt } | null;

/** 動物診所（快 4 歲）：挑一位病人，照圖上的步驟用工具，沒有時限也不會輸 */
export default function ClinicGame() {
  const { settings } = useSettings();
  const [room, setRoom] = useState<Patient[]>(FIRST_ROOM);
  const [seat, setSeat] = useState<number | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const examRef = useRef<Exam | null>(null);
  const [healed, setHealed] = useState(0);
  const [using, setUsing] = useState<Using>(null);
  const busy = useRef(false);
  const target = useRef<{ spot: number; at: Pt } | null>(null);
  const [holding, setHolding] = useState<StepId | null>(null);
  const [patches, setPatches] = useState<Record<number, number>>({});
  const [temp, setTemp] = useState<number | null>(null);
  const [beat, setBeat] = useState(0);
  const [gulp, setGulp] = useState(false);
  /** 拿錯幾次：搖搖頭，正確的工具馬上跳一跳 */
  const [oops, setOops] = useState(0);
  const palRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => say("醫生，請問要先看誰呢？"), 500);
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

  const put = (e: Exam | null) => {
    examRef.current = e;
    setExam(e);
  };

  const svg = () => palRef.current?.querySelector("svg.pal") ?? null;

  const open = (i: number) => {
    const p = room[i];
    const e = startExam(p);
    setSeat(i);
    setPatches({});
    setOops(0);
    busy.current = false;
    put(e);
    audioManager.pop();
    buzz();
    if (p.sick === "cough") sisterSfx.cough();
    say(`${CASES[p.sick].says}。${STEP_SAYS[CASES[p.sick].steps[0]]}`);
  };

  const finish = () => {
    setHealed((n) => n + 1);
    babySfx.fanfare();
    buzz("success");
    later(() => say("我好了！謝謝醫生！"), 250);
    later(() => void audioManager.playFile("/sounds/feedback/clap.mp3"), 700);
    later(() => {
      const i = seat ?? 0;
      setRoom((r) => nextPatient(r, i, Math.random));
      put(null);
      setSeat(null);
      say("下一位要看誰呢？");
    }, DONE_MS);
  };

  /** 處理好一個地方；到下一步就說要做什麼（before 是這一步做完要先說的話） */
  const done = (spot = 0, before = "") => {
    const e = examRef.current;
    if (!e) return;
    const next = advance(e, spot);
    if (next === e) return;
    put(next);
    if (next.step === e.step) {
      if (before) say(before);
      return;
    }
    setOops(0);
    const step = currentStep(next);
    if (!step) {
      finish();
      return;
    }
    audioManager.ding();
    say(before ? `${before}，${STEP_SAYS[step]}` : STEP_SAYS[step]);
  };

  /** 用一段時間才好的工具：用的時候先不能換別的 */
  const workFor = (tool: StepId, at: Pt, ms: number, then: () => void) => {
    busy.current = true;
    setUsing({ tool, at });
    later(() => {
      busy.current = false;
      setUsing(null);
      then();
    }, ms);
  };

  const wipe = (spot: number) => {
    sisterSfx.wipe();
    buzz();
    done(spot);
  };

  const apply = (tool: StepId, bandaid: number) => {
    const hit = target.current;
    const e = examRef.current;
    target.current = null;
    // 飛過去的路上這一步已經被別根手指做完了
    if (!hit || !e || busy.current || currentStep(e) !== tool || e.done.includes(hit.spot)) return;
    switch (tool) {
      case "swab":
        wipe(hit.spot);
        break;
      case "bandaid":
        sisterSfx.stick();
        buzz();
        setPatches((p) => ({ ...p, [hit.spot]: bandaid }));
        done(hit.spot);
        break;
      case "stetho": {
        const belly = e.sick === "tummy";
        for (let i = 0; i < BEATS; i++) {
          later(() => {
            setBeat((n) => n + 1);
            if (belly) sisterSfx.gurgle();
            else sisterSfx.heart();
            buzz();
          }, 250 + i * BEAT_MS);
        }
        workFor("stetho", hit.at, 250 + BEATS * BEAT_MS, () => done(0, belly ? "咕嚕咕嚕，肚子裡有細菌" : "撲通撲通，心跳很好聽"));
        break;
      }
      case "thermo": {
        const hot = e.sick === "fever";
        const top = hot ? 39.2 : 36.5;
        const N = 14;
        for (let i = 0; i <= N; i++) {
          later(() => {
            setTemp(35 + ((top - 35) * i) / N);
            sisterSfx.beep(i === N);
          }, i * 90);
        }
        workFor("thermo", hit.at, N * 90 + 1500, () => {
          setTemp(null);
          done(0, hot ? "三十九度，發燒了" : "三十六度半，沒有發燒");
        });
        break;
      }
      case "ice":
        sisterSfx.ice();
        workFor("ice", hit.at, 2400, () => done(0, "好涼，舒服多了"));
        break;
      case "spoon":
        sisterSfx.munch("milk");
        setGulp(true);
        workFor("spoon", hit.at, 1000, () => {
          setGulp(false);
          done();
        });
        break;
      case "lens":
        busy.current = true;
        setUsing({ tool: "lens", at: hit.at });
        say("把細菌都點掉！");
        break;
    }
  };

  const drop = (tool: StepId, at: Spot | null): Spot | null => {
    const e = examRef.current;
    const el = svg();
    setHolding(null);
    if (!e || !el || busy.current) return null;
    const step = currentStep(e);
    if (!step) return null;
    const r = tryTool(e, tool, at && toPal(el, at.x, at.y));
    if (r.wrong) {
      // 拿起來又放回盤子裡不算拿錯
      const p = at && toPal(el, at.x, at.y);
      if (p && (p.x < -30 || p.x > 230 || p.y < -60 || p.y > 250)) return null;
      sisterSfx.notYet();
      setOops((n) => n + 1);
      say(`現在要${STEP_SAYS[step]}喔`);
      return null;
    }
    if (!r.hit) return null;
    target.current = r.hit;
    return fromPal(el, r.hit.at);
  };

  /** 棉花棒拿著在傷口上擦過去就乾淨，不用放手 */
  const sweep = (x: number, y: number) => {
    const e = examRef.current;
    const el = svg();
    if (!e || !el || currentStep(e) !== "swab") return null;
    const p = toPal(el, x, y);
    const t = targetsOf(e).find((w) => Math.hypot(w.at.x - p.x, w.at.y - p.y) < WIPE);
    if (t) wipe(t.spot);
    return null;
  };

  const zap = (i: number) => {
    const e = examRef.current;
    if (!e || currentStep(e) !== "lens" || e.done.includes(i)) return;
    babySfx.plink(e.done.length * 2);
    buzz();
    if (e.done.length + 1 >= GERMS) {
      busy.current = false;
      setUsing(null);
    }
    done(i, e.done.length + 1 >= GERMS ? "細菌不見了" : "");
  };

  if (!exam) {
    return (
      <div className="clinic clinic-room">
        <RoomScene />
        <header className="clinic-head">
          <h1 className="clinic-title">先看誰呢？</h1>
          <span className="clinic-hearts" aria-label={`看好了 ${healed} 位`}>
            <HeartIcon />
            <b>{healed}</b>
          </span>
        </header>
        <div className="clinic-bench">
          {room.map((p, i) => (
            <button key={p.pal} type="button" className="clinic-seat" aria-label={`${palName(p.pal)}：${CASES[p.sick].says}`} onClick={() => open(i)}>
              <span className="clinic-sitter">
                <SymptomArt sick={p.sick} />
                <PalArt id={p.pal} mouth="sad" eyes="sad" fever={p.sick === "fever" ? 1 : 0}>
                  {p.sick === "fall" && WOUNDS.map((w, k) => <Wound key={k} x={w.x} y={w.y} clean={false} />)}
                </PalArt>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const step = currentStep(exam);
  const steps = CASES[exam.sick].steps;
  const well = step === null;
  const iceAt = steps.indexOf("ice");
  const hot = exam.sick === "fever" && exam.step <= iceAt && using?.tool !== "ice";
  const medicine = holding === "spoon" && step === "spoon";
  const mouth: Mouth = well ? "laugh" : gulp ? "chew" : medicine ? "open" : using?.tool === "ice" || exam.step > 0 ? "smile" : "sad";
  const cleaned = (i: number) => step !== "swab" || exam.done.includes(i);

  return (
    <div className="clinic clinic-exam" data-well={well || undefined}>
      <RoomScene />
      <header className="clinic-head">
        <ol className="clinic-steps" aria-label="步驟">
          {steps.map((s, i) => (
            <Fragment key={s}>
              {i > 0 && <li className="clinic-arrow" aria-hidden />}
              <li className="clinic-step" data-on={i === exam.step || undefined} data-done={i < exam.step || undefined} aria-current={i === exam.step ? "step" : undefined}>
                <ToolIcon id={s} />
                {i < exam.step && (
                  <span className="clinic-check">
                    <Icon name="check" size={18} />
                  </span>
                )}
              </li>
            </Fragment>
          ))}
        </ol>
        <h1 className="clinic-title" aria-live="polite">
          {using?.tool === "lens" ? "把細菌都點掉！" : step ? STEP_SAYS[step] : "謝謝醫生！"}
        </h1>
      </header>

      <div className="clinic-stage">
        <div ref={palRef} className="clinic-pal">
          <button
            type="button"
            key={`o${oops}`}
            className="clinic-body"
            data-oops={oops > 0 || undefined}
            aria-label={`${palName(exam.pal)}，點一下再聽一次`}
            onClick={() => {
              if (well) sisterSfx.giggle();
              else say(`${CASES[exam.sick].says}。${step ? STEP_SAYS[step] : ""}`);
            }}
          >
            <PalArt
              id={exam.pal}
              mouth={mouth}
              eyes={well || using?.tool === "ice" ? "happy" : exam.step === 0 ? "sad" : "open"}
              fever={hot ? 1 : 0}
              wave={well}
            >
              {exam.sick === "fall" &&
                WOUNDS.map((w, i) =>
                  patches[i] !== undefined ? (
                    <BandaidOn key={i} index={patches[i]} x={w.x} y={w.y} />
                  ) : (
                    <Wound key={i} x={w.x} y={w.y} clean={cleaned(i)} />
                  )
                )}
              {holding && holding === step && targetsOf(exam).map((t) => <circle key={t.spot} className="clinic-target" cx={t.at.x} cy={t.at.y} r="27" />)}
              {using && using.tool !== "lens" && (
                <>
                  {using.tool === "stetho" && beat > 0 && <circle key={beat} className="clinic-beat" cx={using.at.x} cy={using.at.y} r="24" />}
                  <ToolOn id={using.tool} x={using.at.x} y={using.at.y + (using.tool === "ice" ? -8 : 0)} />
                </>
              )}
            </PalArt>
          </button>
          {temp !== null && (
            <div className="clinic-temp" data-hot={temp >= 37.5 || undefined}>
              {temp.toFixed(1)}°
            </div>
          )}
          {using?.tool === "lens" && (
            <div className="clinic-lens">
              {GERM_AT.map(
                ([x, y], i) =>
                  !exam.done.includes(i) && (
                    <button
                      key={i}
                      type="button"
                      aria-label="細菌"
                      className="clinic-germ"
                      style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -0.7}s` }}
                      onPointerDown={() => zap(i)}
                      onClick={(e) => e.detail === 0 && zap(i)}
                    >
                      <GermArt index={i} />
                    </button>
                  )
              )}
            </div>
          )}
          {well && (
            <div className="feed-hearts" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} style={{ left: `${12 + i * 18}%`, animationDelay: `${i * 0.12}s` }}>
                  <HeartIcon />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="clinic-tray" data-bandaid={step === "bandaid" || undefined} data-off={using !== null || well || undefined}>
        {step === "bandaid"
          ? BANDAIDS.map((b, i) => (
              <DragItem
                key={b.id}
                label={`${b.name}圖案的 OK 繃`}
                className="clinic-tool"
                onGrab={() => setHolding("bandaid")}
                onDrop={(at) => drop("bandaid", at)}
                onArrive={() => apply("bandaid", i)}
                onHome={() => setHolding(null)}
              >
                <BandaidIcon index={i} />
              </DragItem>
            ))
          : TOOLS.map((t) => (
              <DragItem
                key={t.id}
                label={t.name}
                className={`clinic-tool ${t.id === step ? (oops ? "clinic-tool-now" : "clinic-tool-next") : ""}`}
                onGrab={() => {
                  setHolding(t.id);
                  say(t.name);
                }}
                onDrag={t.id === "swab" ? sweep : undefined}
                onDrop={(at) => drop(t.id, at)}
                onArrive={() => apply(t.id, 0)}
                onHome={() => setHolding(null)}
              >
                <ToolIcon id={t.id} />
              </DragItem>
            ))}
      </div>
    </div>
  );
}

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M12 21C-2 12 3 3 8 3q3 0 4 3 1-3 4-3c5 0 10 9-4 18z" fill="#F0629B" />
    </svg>
  );
}

/** 牆上淡淡的小十字 */
const PLUSES = Array.from({ length: 24 }, (_, i) => {
  const x = 25 + (i % 8) * 50;
  const y = 40 + Math.floor(i / 8) * 60 + (i % 2) * 28;
  return `M${x - 7} ${y}h14M${x} ${y - 7}v14`;
}).join("");

/** 診所的牆和地板 */
function RoomScene() {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <path d="M0 0h400v300H0z" fill="#CFEFEC" />
      <path d="M0 210h400v90H0z" fill="#9FD8D2" />
      <path d="M0 204h400v9H0z" fill="#fff" />
      <path d={PLUSES} stroke="#BFE6E2" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
