"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { consumeTicks } from "@/lib/tank/sim";
import { mergeAxis } from "@/lib/raiden/stick";
import { DISTRICT_NAMES, districtAt, type District } from "@/lib/city/map";
import { STATIONS, radioBar } from "@/lib/city/radio";
import {
  CAR_SPECS,
  DELIVERY_STOPS,
  GARAGE_COST,
  MAX_WANTED,
  clockHour,
  createGame,
  findCar,
  hasSiren,
  step,
  type CarKind,
  type GameEvent,
  type GameState,
  type HintCode,
  type Mission,
  type MissionKind,
} from "@/lib/city/sim";
import { buildMinimap, drawGame, drawMinimap, updateCamera, updateFx, type Camera, type Fx } from "./cityRender";
import RaidenStick from "./RaidenStick";

const KEY_X: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const KEY_Y: Record<string, number> = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 };
const ACTION_KEYS = new Set(["KeyE", "KeyF", "Enter"]);
const HORN_KEYS = new Set(["KeyH", "KeyQ"]);
const PUNCH_KEYS = new Set(["KeyJ", "KeyZ"]);
const SHOOT_KEYS = new Set(["KeyK", "KeyX"]);
const BRAKE_KEYS = new Set(["Space", "ShiftLeft", "ShiftRight"]);
const JOB_KEYS = new Set(["KeyT"]);
const RADIO_KEYS = new Set(["KeyR"]);

const BEST_KEY = "tinytap-city-best";
const RECORDS_KEY = "tinytap-city-records";
const MINI = 112;

const CAR_NAMES: Record<CarKind, string> = {
  sedan: "轎車",
  taxi: "計程車",
  sports: "跑車",
  van: "貨車",
  police: "警車",
  pickup: "小貨卡",
  bus: "公車",
  ambulance: "救護車",
  firetruck: "消防車",
};

const HINTS: Record<HintCode, string> = {
  needCar: "開車過來才能接這份工作 🚗",
  garageWalk: "把車開進來，可以修車、換顏色 🔧",
  garagePolice: "警車太顯眼了，不能噴漆",
  garageWatched: "警察就在旁邊看著！先甩開他們",
  garageCash: `錢不夠，修車噴漆要 $${GARAGE_COST}`,
  needTaxi: "坐上計程車才能載客 🚕",
  busy: "先把手上的工作做完",
};

const MISSION_START: Record<MissionKind, string> = {
  taxi: "開始載客！跟著黃色箭頭去接客人 🚕",
  delivery: `快遞工作！把 ${DELIVERY_STOPS} 個包裹送到黃色光圈 📦`,
  race: "計時賽！衝過每一個黃色檢查點 🏁",
};

/** 紀錄：計時賽最快幾秒、計程車一次最多載幾位、送完幾次快遞 */
interface Records {
  race: number;
  taxi: number;
  delivery: number;
}

const RECORDS0: Records = { race: 0, taxi: 0, delivery: 0 };

interface MissionHud {
  kind: MissionKind;
  phase: Mission["phase"];
  secs: number;
  done: number;
  total: number;
  earned: number;
}

interface Hud {
  cash: number;
  wanted: number;
  inCar: CarKind | null;
  canEnter: boolean;
  hp: number;
  busted: boolean;
  siren: boolean;
  night: boolean;
  heli: boolean;
  district: District;
  mission: MissionHud | null;
}

const HUD0: Hud = {
  cash: 0,
  wanted: 0,
  inCar: null,
  canEnter: false,
  hp: 1,
  busted: false,
  siren: false,
  night: false,
  heli: false,
  district: "downtown",
  mission: null,
};

function sameMission(a: MissionHud | null, b: MissionHud | null): boolean {
  if (!a || !b) return a === b;
  return a.kind === b.kind && a.phase === b.phase && a.secs === b.secs && a.done === b.done && a.earned === b.earned;
}

function missionLabel(m: MissionHud): string {
  if (m.kind === "taxi") return m.phase === "pickup" ? "🚕 去接客人" : "🚕 送客人到目的地";
  if (m.kind === "delivery") return `📦 送包裹 ${m.done + 1}/${m.total}`;
  return `🏁 檢查點 ${m.done + 1}/${m.total}`;
}

function readRecords(): Records {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY) ?? "{}") as Partial<Records>;
    return { race: Number(r.race) || 0, taxi: Number(r.taxi) || 0, delivery: Number(r.delivery) || 0 };
  } catch {
    return RECORDS0;
  }
}

/** 引擎聲與警笛：兩個一直開著的振盪器，音量平常是 0 */
interface Motor {
  bus: GainNode;
  engine: OscillatorNode;
  engineGain: GainNode;
  siren: OscillatorNode;
  sirenGain: GainNode;
}

function createMotor(): Motor | null {
  const ctx = audioManager.context;
  const bus = audioManager.createMusicBus();
  if (!ctx || !bus) return null;
  const engine = ctx.createOscillator();
  engine.type = "sawtooth";
  engine.frequency.value = 45;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 380;
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engine.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(bus);
  const siren = ctx.createOscillator();
  siren.type = "square";
  siren.frequency.value = 700;
  const sirenFilter = ctx.createBiquadFilter();
  sirenFilter.type = "lowpass";
  sirenFilter.frequency.value = 1600;
  const sirenGain = ctx.createGain();
  sirenGain.gain.value = 0;
  siren.connect(sirenFilter);
  sirenFilter.connect(sirenGain);
  sirenGain.connect(bus);
  engine.start();
  siren.start();
  return { bus, engine, engineGain, siren, sirenGain };
}

function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function honk() {
  const ctx = audioManager.context;
  const bus = audioManager.createMusicBus();
  if (!ctx || !bus) return;
  const t = ctx.currentTime;
  audioManager.scheduleNote(bus, 349, t, 0.32);
  audioManager.scheduleNote(bus, 440, t, 0.32);
  setTimeout(() => bus.disconnect(), 700);
}

export default function CityGame() {
  const { settings } = useSettings();
  const [screen, setScreen] = useState<"title" | "play">("title");
  const [hud, setHud] = useState<Hud>(HUD0);
  const [message, setMessage] = useState<string | null>(null);
  const [best, setBest] = useState(0);
  const [braking, setBraking] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const [records, setRecords] = useState<Records>(RECORDS0);
  /** 收音機轉到第幾台，-1 是關掉 */
  const [radio, setRadio] = useState(0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState | null>(null);
  const camRef = useRef<Camera>({ x: 0, y: 0, zoom: 1.4 });
  const fxRef = useRef<Fx[]>([]);
  const miniImgRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const keysRef = useRef(new Set<string>());
  const stickRef = useRef({ dx: 0, dy: 0 });
  const actionRef = useRef(false);
  const hornRef = useRef(false);
  const brakeRef = useRef(false);
  const punchRef = useRef(false);
  const shootRef = useRef(false);
  const jobRef = useRef(false);
  const recordsRef = useRef<Records>(RECORDS0);
  const radioRef = useRef<{ station: number; bar: number; nextTime: number; bus: GainNode | null }>({ station: 0, bar: 0, nextTime: 0, bus: null });
  const areaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shotSoundRef = useRef(0);
  const accRef = useRef(0);
  const hudRef = useRef<Hud>(HUD0);
  const bestRef = useRef(0);
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const id = setTimeout(() => {
      bestRef.current = readBest();
      setBest(bestRef.current);
      recordsRef.current = readRecords();
      setRecords(recordsRef.current);
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const say = useCallback((text: string, ms = 1800) => {
    setMessage(text);
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setMessage(null), ms);
  }, []);

  /** 收音機換台：一台一台轉，最後是關掉 */
  const cycleRadio = useCallback(() => {
    const r = radioRef.current;
    r.station = r.station + 1 >= STATIONS.length ? -1 : r.station + 1;
    r.bus?.disconnect();
    r.bus = null;
    setRadio(r.station);
    say(r.station < 0 ? "📻 收音機關掉了" : `📻 ${STATIONS[r.station].name}`, 1200);
  }, [say]);

  const start = async () => {
    await audioManager.resume();
    audioManager.chipJingle("stageStart");
    const g = createGame((Date.now() >>> 0) || 1);
    gameRef.current = g;
    camRef.current = { x: g.player.x, y: g.player.y, zoom: 1.45 };
    fxRef.current = [];
    miniImgRef.current = buildMinimap(g);
    accRef.current = 0;
    hudRef.current = HUD0;
    setHud(HUD0);
    setScreen("play");
    say("自由活動！走到車子旁邊按「上車」", 2600);
  };

  // 畫布大小跟著畫面
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const resize = () => {
      const w = wrapper.clientWidth;
      const h = wrapper.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      sizeRef.current = { w, h, dpr };
      const c = canvasRef.current;
      if (c) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const m = miniRef.current;
      if (m) {
        m.width = Math.round(MINI * dpr);
        m.height = Math.round(MINI * dpr);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapper);
    return () => ro.disconnect();
  }, [screen]);

  // 主迴圈
  useEffect(() => {
    if (screen !== "play") return;

    const onEvent = (e: GameEvent, g: GameState) => {
      const fx = fxRef.current;
      switch (e.type) {
        case "crash":
          audioManager.chip(e.power > 160 ? "boomS" : "brick");
          for (let i = 0; i < Math.min(14, e.power / 12); i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 60 + Math.random() * 120;
            fx.push({ kind: "spark", x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, max: 0.35 });
          }
          break;
        case "coin":
          audioManager.chip(e.value >= 50 ? "medal" : "powerGet");
          fx.push({ kind: "text", x: e.x, y: e.y - 10, vx: 0, vy: -40, life: 0.9, max: 0.9, text: `+$${e.value}`, color: e.value >= 50 ? "#80F5FF" : "#FFEB3B" });
          if (g.cash > bestRef.current) {
            bestRef.current = g.cash;
            try {
              localStorage.setItem(BEST_KEY, String(g.cash));
            } catch {
              // 存不了就算了
            }
          }
          break;
        case "enter":
          audioManager.chip("pause");
          say(e.kind === "police" ? "開警車！小心被追 🚓" : `坐上${CAR_NAMES[e.kind]}了！`, 1400);
          break;
        case "exit":
          audioManager.chip("pause");
          break;
        case "horn":
          honk();
          break;
        case "pedHit":
          audioManager.chip("armorHit");
          fx.push({ kind: "text", x: e.x, y: e.y - 14, vx: 0, vy: -30, life: 1, max: 1, text: "哎唷！", color: "#FFFFFF" });
          break;
        case "playerHit":
          audioManager.chip("armorHit");
          say("哎唷！走路要看車", 1400);
          break;
        case "wanted":
          audioManager.chipJingle("warning");
          say(`通緝 ${"★".repeat(e.level)}　警察來了！`, 2000);
          break;
        case "calm":
          audioManager.chip("life");
          say(e.level === 0 ? "甩掉警察了！😎" : `通緝降到 ${"★".repeat(e.level)}`, 1800);
          break;
        case "busted":
          audioManager.chipJingle("gameOver");
          say(e.fine > 0 ? `被警察抓到了！罰 $${e.fine}` : "被警察抓到了！", 2600);
          break;
        case "free":
          say("從警察局重新出發", 1600);
          break;
        case "wreck":
          audioManager.chip("boomL");
          if (e.withPlayer) say("車子撞壞了！換一台吧", 1800);
          break;
        case "punch":
          audioManager.pop();
          break;
        case "punchHit":
          audioManager.chip("armorHit");
          fx.push({ kind: "text", x: e.x, y: e.y - 14, vx: 0, vy: -30, life: 0.8, max: 0.8, text: "砰！", color: "#FFFFFF" });
          break;
        case "shoot":
          // 連發時隔一發才響一次，不會太吵
          if (shotSoundRef.current++ % 2 === 0) audioManager.bubble();
          break;
        case "splash":
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 30 + Math.random() * 60;
            fx.push({ kind: "drop", x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, max: 0.35 });
          }
          break;
        case "scare":
          fx.push({ kind: "text", x: e.x, y: e.y - 14, vx: 0, vy: -30, life: 0.9, max: 0.9, text: "哇！", color: "#B3E5FC" });
          break;
        case "carjack":
          say("司機嚇跑了！車子是你的了", 1400);
          break;
        case "siren":
          audioManager.chip("pause");
          say(e.on ? "🚨 鳴笛！大家讓一讓" : "鳴笛關掉了", 1200);
          break;
        case "donut":
          audioManager.chip("life");
          fx.push({ kind: "text", x: e.x, y: e.y - 10, vx: 0, vy: -40, life: 1, max: 1, text: "🍩", color: "#FFFFFF" });
          say(e.level === 0 ? "警察吃了甜甜圈，不追你了 🍩" : "警察吃了甜甜圈，通緝少一顆星 🍩", 2000);
          break;
        case "heli":
          audioManager.chipJingle("warning");
          say("直升機出動了！🚁", 2200);
          break;
        case "garage": {
          audioManager.success();
          const car = findCar(g, g.player.car);
          if (car) {
            for (let i = 0; i < 26; i++) {
              const a = Math.random() * Math.PI * 2;
              const v = 40 + Math.random() * 90;
              fx.push({ kind: "spark", x: car.x, y: car.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, color: car.color });
            }
          }
          const what = e.painted ? "換了新顏色" : "車子修好了";
          say(hudRef.current.wanted > 0 ? `${what}，警察認不出你了！-$${e.cost}` : `${e.painted ? "車子修好、換新顏色了" : what}！-$${e.cost}`, 2400);
          break;
        }
        case "hint":
          audioManager.chip("steel");
          say(HINTS[e.code], 2200);
          break;
        case "missionStart":
          audioManager.chipJingle("stageStart");
          say(MISSION_START[e.kind], 3000);
          break;
        case "missionStep":
          if (e.pay > 0) {
            audioManager.chip("medal");
            fx.push({ kind: "text", x: e.x, y: e.y - 16, vx: 0, vy: -36, life: 1.3, max: 1.3, text: `+$${e.pay}`, color: "#76FF03" });
          } else audioManager.chip("powerAppear");
          if (e.kind === "taxi") say(e.pay > 0 ? `收到車資 $${e.pay}！下一位客人在等` : "客人上車了！送到黃色光圈", 2200);
          else if (e.kind === "delivery" && e.done < e.total) say(`送到了！還有 ${e.total - e.done} 個包裹`, 1800);
          break;
        case "missionEnd": {
          if (e.reason === "busted") break;
          const rec = { ...recordsRef.current };
          let newRecord = false;
          if (e.success) {
            const secs = Math.round(e.ticks / 6) / 10;
            if (e.kind === "race" && (rec.race === 0 || secs < rec.race)) {
              rec.race = secs;
              newRecord = true;
            } else if (e.kind === "taxi" && e.done > rec.taxi) {
              rec.taxi = e.done;
              newRecord = true;
            } else if (e.kind === "delivery") rec.delivery++;
            recordsRef.current = rec;
            setRecords(rec);
            try {
              localStorage.setItem(RECORDS_KEY, JSON.stringify(rec));
            } catch {
              // 存不了就算了
            }
            audioManager.chipJingle("stageClear");
            const tail = newRecord ? "　🏆 新紀錄！" : "";
            if (e.kind === "race") say(`完賽！${secs} 秒，獎金 $${e.earned}${tail}`, 3600);
            else if (e.kind === "taxi") say(`收工！載了 ${e.done} 位客人，賺 $${e.earned}${tail}`, 3600);
            else say(`包裹全部送完！賺 $${e.earned}`, 3600);
          } else {
            audioManager.wrong();
            say(e.reason === "time" ? "時間到！下次再快一點" : e.reason === "wreck" ? "車子壞了，工作取消" : "下車了，工作取消", 2400);
          }
          break;
        }
      }
    };

    const pushHud = (g: GameState) => {
      const car = findCar(g, g.player.car);
      let canEnter = false;
      if (!car) {
        canEnter = g.cars.some(
          (c) => !c.wrecked && Math.hypot(c.x - g.player.x, c.y - g.player.y) - CAR_SPECS[c.kind].width / 2 < 42
        );
      }
      const hour = clockHour(g.tick);
      const m = g.mission;
      const next: Hud = {
        cash: g.cash,
        wanted: g.wanted,
        inCar: car ? car.kind : null,
        canEnter,
        hp: car ? Math.round((car.hp / CAR_SPECS[car.kind].hp) * 10) / 10 : 1,
        busted: g.bustedTicks > 0,
        siren: car?.siren ?? false,
        night: hour < 6 || hour >= 18.5,
        heli: g.heli !== null && !g.heli.leaving,
        district: districtAt(car?.x ?? g.player.x, car?.y ?? g.player.y),
        mission: m ? { kind: m.kind, phase: m.phase, secs: Math.ceil(m.timer / 60), done: m.done, total: m.total, earned: m.earned } : null,
      };
      const prev = hudRef.current;
      if (
        prev.cash !== next.cash ||
        prev.wanted !== next.wanted ||
        prev.inCar !== next.inCar ||
        prev.canEnter !== next.canEnter ||
        prev.hp !== next.hp ||
        prev.busted !== next.busted ||
        prev.siren !== next.siren ||
        prev.night !== next.night ||
        prev.heli !== next.heli ||
        prev.district !== next.district ||
        !sameMission(prev.mission, next.mission)
      ) {
        if (prev.inCar !== next.inCar) {
          // 上下車時按鈕會換一組：原本按住的甩尾、水槍放開
          brakeRef.current = false;
          shootRef.current = false;
          setBraking(false);
          setShooting(false);
        }
        if (prev.district !== next.district) {
          // 開進另一區：跳出區名
          setArea(DISTRICT_NAMES[next.district]);
          if (areaTimerRef.current) clearTimeout(areaTimerRef.current);
          areaTimerRef.current = setTimeout(() => setArea(null), 2600);
        }
        hudRef.current = next;
        setHud(next);
        if (next.cash > bestRef.current) bestRef.current = next.cash;
      }
    };

    // 引擎聲、警笛、收音機
    const motor = createMotor();
    const radioState = radioRef.current;
    const updateAudio = (g: GameState, now: number) => {
      const actx = audioManager.context;
      if (!actx) return;
      const t = actx.currentTime;
      const car = findCar(g, g.player.car);
      const driving = car !== undefined && g.bustedTicks === 0;
      if (motor) {
        const ratio = car ? Math.min(1, Math.hypot(car.vx, car.vy) / CAR_SPECS[car.kind].maxSpeed) : 0;
        motor.engine.frequency.setTargetAtTime(42 + ratio * 92, t, 0.06);
        motor.engineGain.gain.setTargetAtTime(driving ? 0.035 + ratio * 0.05 : 0, t, 0.08);
        // 自己鳴笛，或是追捕的警車靠近
        let vol = car?.siren ? 0.03 : 0;
        if (g.bustedTicks === 0) {
          const px = car?.x ?? g.player.x;
          const py = car?.y ?? g.player.y;
          for (const c of g.cars) {
            if (!c.chase || c.wrecked) continue;
            const d = Math.hypot(c.x - px, c.y - py);
            if (d < 560) vol = Math.max(vol, 0.035 * (1 - d / 560));
          }
        }
        motor.siren.frequency.setTargetAtTime(Math.floor(now / 380) % 2 === 0 ? 620 : 830, t, 0.04);
        motor.sirenGain.gain.setTargetAtTime(vol, t, 0.1);
      }
      // 收音機：坐在車上才有，提前一點把下一小節排進去
      const station = STATIONS[radioState.station];
      if (driving && station && actx.state === "running") {
        if (!radioState.bus) {
          radioState.bus = audioManager.createMusicBus();
          if (radioState.bus) radioState.bus.gain.value = 0.3;
          radioState.bar = 0;
          radioState.nextTime = t + 0.08;
        }
        if (radioState.nextTime < t) radioState.nextTime = t + 0.05;
        while (radioState.bus && radioState.nextTime < t + 0.3) {
          const bar = radioBar(station, radioState.bar++);
          for (const n of bar.notes) audioManager.scheduleNote(radioState.bus, n.freq, radioState.nextTime + n.at, n.dur);
          for (const b of bar.beats) audioManager.scheduleBeat(radioState.bus, radioState.nextTime + b.at, b.kind);
          radioState.nextTime += bar.length;
        }
      } else if (radioState.bus) {
        radioState.bus.disconnect();
        radioState.bus = null;
      }
    };
    const silence = () => {
      const actx = audioManager.context;
      if (motor && actx) {
        motor.engineGain.gain.setTargetAtTime(0, actx.currentTime, 0.02);
        motor.sirenGain.gain.setTargetAtTime(0, actx.currentTime, 0.02);
      }
      radioState.bus?.disconnect();
      radioState.bus = null;
    };
    // 切到背景時畫面不會動，聲音也要停
    const onVisibility = () => {
      if (document.hidden) silence();
    };
    document.addEventListener("visibilitychange", onVisibility);

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const g = gameRef.current;
      if (!g) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      const { steps, acc } = consumeTicks(accRef.current, dt);
      accRef.current = acc;
      let kx = 0;
      let ky = 0;
      keysRef.current.forEach((k) => {
        kx += KEY_X[k] ?? 0;
        ky += KEY_Y[k] ?? 0;
      });
      const dx = mergeAxis(Math.sign(kx), stickRef.current.dx);
      const dy = mergeAxis(Math.sign(ky), stickRef.current.dy);
      const events: GameEvent[] = [];
      for (let i = 0; i < steps; i++) {
        step(
          g,
          {
            dx,
            dy,
            action: actionRef.current,
            horn: hornRef.current,
            handbrake: brakeRef.current,
            punch: punchRef.current,
            shoot: shootRef.current,
            job: jobRef.current,
          },
          events
        );
        actionRef.current = false;
        hornRef.current = false;
        punchRef.current = false;
        jobRef.current = false;
      }
      for (const e of events) onEvent(e, g);
      pushHud(g);
      updateAudio(g, now);
      updateCamera(camRef.current, g, dt);
      fxRef.current = updateFx(fxRef.current, g, dt);

      const { w, h, dpr } = sizeRef.current;
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx && w > 0) drawGame(ctx, g, camRef.current, fxRef.current, w, h, dpr, now / 1000);
      const mctx = miniRef.current?.getContext("2d");
      if (mctx && miniImgRef.current) drawMinimap(mctx, g, miniImgRef.current, MINI, dpr, now / 1000);
    };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code in KEY_X ||
        e.code in KEY_Y ||
        ACTION_KEYS.has(e.code) ||
        HORN_KEYS.has(e.code) ||
        BRAKE_KEYS.has(e.code) ||
        PUNCH_KEYS.has(e.code) ||
        SHOOT_KEYS.has(e.code) ||
        JOB_KEYS.has(e.code) ||
        RADIO_KEYS.has(e.code)
      ) {
        e.preventDefault();
      }
      if (e.repeat) return;
      keysRef.current.add(e.code);
      if (ACTION_KEYS.has(e.code)) actionRef.current = true;
      if (HORN_KEYS.has(e.code)) hornRef.current = true;
      if (BRAKE_KEYS.has(e.code)) brakeRef.current = true;
      if (PUNCH_KEYS.has(e.code)) punchRef.current = true;
      if (SHOOT_KEYS.has(e.code)) shootRef.current = true;
      if (JOB_KEYS.has(e.code)) jobRef.current = true;
      if (RADIO_KEYS.has(e.code)) cycleRadio();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (BRAKE_KEYS.has(e.code)) brakeRef.current = false;
      if (SHOOT_KEYS.has(e.code)) shootRef.current = false;
    };
    const keys = keysRef.current;
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVisibility);
      keys.clear();
      radioState.bus?.disconnect();
      radioState.bus = null;
      if (motor) {
        motor.engine.stop();
        motor.siren.stop();
        motor.bus.disconnect();
      }
    };
  }, [screen, say, cycleRadio]);

  useEffect(
    () => () => {
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
      if (areaTimerRef.current) clearTimeout(areaTimerRef.current);
    },
    []
  );

  const holdBrake = (on: boolean) => {
    brakeRef.current = on;
    setBraking(on);
  };

  const holdShoot = (on: boolean) => {
    shootRef.current = on;
    setShooting(on);
  };

  return (
    <div
      ref={wrapperRef}
      className="fixed inset-0 bg-[#2d3036] select-none overflow-hidden"
      style={{ touchAction: "none" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {screen === "title" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[radial-gradient(circle_at_50%_30%,#3949AB_0%,#1A1F3A_60%,#0B0D1A_100%)] p-6 overflow-y-auto">
          <div className="w-full max-w-md landscape:max-w-xl my-auto text-center text-white">
            <div className="text-6xl landscape:text-4xl mb-2">🚗🏙️</div>
            <h1 className="text-4xl font-black tracking-wide text-[#FFD54F] drop-shadow-[0_3px_0_#E65100]">城市狂飆</h1>
            <p className="mt-2 text-base font-bold text-white/85">海島上的大城市，愛去哪就去哪！</p>
            {best > 0 && <p className="mt-1 text-sm font-bold text-[#FFD54F]">最多存到 ${best}</p>}
            {(records.race > 0 || records.taxi > 0 || records.delivery > 0) && (
              <p className="mt-0.5 text-xs font-bold text-white/70">
                {records.race > 0 && `🏁 計時賽 ${records.race} 秒　`}
                {records.taxi > 0 && `🚕 一次載 ${records.taxi} 位　`}
                {records.delivery > 0 && `📦 送完 ${records.delivery} 次`}
              </p>
            )}
            <button
              type="button"
              onClick={start}
              className="mt-4 w-full rounded-2xl bg-[#FFC107] py-4 landscape:py-3 text-2xl font-black text-[#3E2723] shadow-[0_6px_0_#E65100] active:translate-y-1 active:shadow-[0_2px_0_#E65100]"
            >
              ▶ 開始
            </button>
            <ul className="mt-4 space-y-1.5 text-left text-sm font-bold text-white/80 bg-black/30 rounded-2xl p-4">
              <li>🕹️ 左下搖桿：走路，坐車時往哪裡推車就往哪裡開</li>
              <li>🚗 走到車子旁邊按「上車」，會走到車門開門坐進去，任何車都能開</li>
              <li>💰 撿路上的錢，鑽石最值錢</li>
              <li>👊 走路時可以出拳，💦 按住水槍連發：路人會嚇得丟下錢，司機會嚇得下車</li>
              <li>🌀 開車時按住「甩尾」可以漂移，📯 按喇叭讓路人讓開，📻 可以換電台</li>
              <li>🚕 坐上計程車按「載客」賺車資；📦 快遞中心送包裹、🏁 賽車俱樂部跑計時賽（開車進光圈）</li>
              <li>🚓 打人、撞人或惹警察會被通緝，三顆星直升機會來；躲開一陣子就沒事</li>
              <li>🔧 把車開進修車噴漆廠：修好、換顏色，警察就認不出你；🍩 甜甜圈可以少一顆星</li>
              <li>🚒 警車、救護車、消防車可以鳴笛，消防車還能噴水；公車、小貨卡也都能開</li>
              <li>⌨️ 鍵盤：方向鍵移動、E 上下車、J 出拳、K 水槍、空白鍵甩尾、H 喇叭、T 載客、R 電台</li>
            </ul>
          </div>
        </div>
      )}

      {screen === "play" && (
        <>
          {/* 上方：錢、通緝星 */}
          <div className="absolute top-3 left-20 z-20 flex flex-col gap-1 pointer-events-none">
            <div className="rounded-xl bg-black/55 px-3 py-1 text-2xl font-black text-[#76FF03] tabular-nums drop-shadow">${hud.cash}</div>
            <div className="flex gap-0.5 text-xl leading-none drop-shadow">
              {Array.from({ length: MAX_WANTED }, (_, i) => (
                <span
                  key={i}
                  className={i < hud.wanted ? "text-[#FFD600] animate-pulse" : "text-white/25"}
                >
                  ★
                </span>
              ))}
            </div>
            {hud.inCar && (
              <div className="mt-1 w-24 rounded-full bg-black/50 p-0.5">
                <div
                  className="h-2 rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(4, hud.hp * 100))}%`,
                    backgroundColor: hud.hp > 0.5 ? "#76FF03" : hud.hp > 0.25 ? "#FFC400" : "#FF1744",
                  }}
                />
              </div>
            )}
          </div>

          {/* 右上：小地圖 */}
          <canvas
            ref={miniRef}
            className="absolute top-3 right-3 z-20 rounded-full shadow-lg pointer-events-none"
            style={{ width: MINI, height: MINI }}
          />

          {/* 小地圖旁邊：白天 / 晚上、直升機 */}
          <div className="absolute top-3 z-20 flex flex-col items-center gap-1 text-xl leading-none drop-shadow pointer-events-none" style={{ right: MINI + 18 }}>
            <span>{hud.night ? "🌙" : "☀️"}</span>
            {hud.heli && <span className="animate-pulse">🚁</span>}
          </div>

          {/* 小地圖下面：收音機（坐車時） */}
          {hud.inCar && (
            <button
              type="button"
              aria-label="收音機換台"
              onPointerDown={(e) => {
                e.preventDefault();
                cycleRadio();
              }}
              className={`absolute right-3 z-20 w-11 h-11 rounded-full border-2 text-xl shadow-lg active:translate-y-0.5 ${
                radio >= 0 ? "bg-[#263238]/90 border-[#80CBC4]" : "bg-black/50 border-white/30 opacity-60"
              }`}
              style={{ top: MINI + 20 }}
            >
              📻
            </button>
          )}

          {/* 中間：工作、區名、訊息 */}
          <div className="absolute z-20 flex flex-col items-center gap-1.5 pointer-events-none inset-x-14 top-[132px] landscape:inset-x-56 landscape:top-3">
            {hud.mission && (
              <div className="rounded-2xl border-2 border-[#FFEA00] bg-black/75 px-3 py-1.5 text-center text-white shadow-lg">
                <div className="text-base font-black leading-tight">{missionLabel(hud.mission)}</div>
                <div className="flex items-center justify-center gap-3 text-sm font-black tabular-nums">
                  <span className={hud.mission.secs <= 6 ? "text-[#FF5252] animate-pulse" : "text-[#FFEA00]"}>⏱ {hud.mission.secs}</span>
                  {hud.mission.kind === "taxi" && <span>🙋 {hud.mission.done}</span>}
                  <span className="text-[#76FF03]">${hud.mission.earned}</span>
                </div>
              </div>
            )}
            {area && (
              <span className="rounded-full bg-[#0D47A1]/80 px-4 py-1 text-base font-black tracking-widest text-white shadow animate-bounce-in">
                📍 {area}
              </span>
            )}
            {message && (
              <span className="rounded-2xl bg-black/70 px-4 py-2 text-center text-lg font-black text-white shadow-lg animate-bounce-in">{message}</span>
            )}
          </div>

          {hud.busted && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 pointer-events-none">
              <div className="rounded-3xl bg-[#0D47A1]/90 border-4 border-[#FF1744] px-8 py-5 text-center text-white animate-bounce-in">
                <div className="text-5xl">🚓</div>
                <div className="mt-1 text-3xl font-black">被抓到了！</div>
              </div>
            </div>
          )}

          {/* 左下：搖桿 */}
          <RaidenStick
            className="absolute z-20 left-4 bottom-4 w-36 h-36 landscape:w-32 landscape:h-32"
            onMove={(dx, dy) => {
              stickRef.current = { dx, dy };
            }}
          />

          {/* 右下：按鈕 */}
          <div className="absolute z-20 right-4 bottom-4 flex items-end gap-3">
            <div className="flex flex-col gap-3">
              {hud.inCar ? (
                <>
                  {hud.inCar === "taxi" && !hud.mission && (
                    <button
                      type="button"
                      aria-label="開始載客"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        jobRef.current = true;
                      }}
                      className="w-14 h-14 rounded-full bg-[#FDD835] border-4 border-[#212121] text-2xl shadow-[0_4px_0_#5f4b00] active:translate-y-0.5 animate-pulse"
                    >
                      🚕
                    </button>
                  )}
                  {hud.inCar === "firetruck" && (
                    <button
                      type="button"
                      aria-label="噴水（按住）"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        holdShoot(true);
                      }}
                      onPointerUp={() => holdShoot(false)}
                      onPointerCancel={() => holdShoot(false)}
                      className={`w-14 h-14 rounded-full border-4 text-2xl shadow-[0_4px_0_#01579b] ${
                        shooting ? "bg-[#81D4FA] border-white translate-y-0.5" : "bg-[#29B6F6] border-[#0277BD]"
                      }`}
                    >
                      💦
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={hasSiren(hud.inCar) ? "鳴笛開關" : "喇叭"}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      hornRef.current = true;
                    }}
                    className={`w-14 h-14 rounded-full border-4 text-2xl shadow-[0_4px_0_#8d3b00] active:translate-y-0.5 ${
                      hud.siren ? "bg-[#FF5252] border-white animate-pulse" : "bg-[#FFB300] border-[#E65100]"
                    }`}
                  >
                    {hasSiren(hud.inCar) ? "🚨" : "📯"}
                  </button>
                  <button
                    type="button"
                    aria-label="甩尾（按住）"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      holdBrake(true);
                    }}
                    onPointerUp={() => holdBrake(false)}
                    onPointerCancel={() => holdBrake(false)}
                    className={`w-14 h-14 rounded-full border-4 text-2xl shadow-[0_4px_0_#311b92] ${
                      braking ? "bg-[#B388FF] border-white translate-y-0.5" : "bg-[#7C4DFF] border-[#4527A0]"
                    }`}
                  >
                    🌀
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label="水槍（按住連發）"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      holdShoot(true);
                    }}
                    onPointerUp={() => holdShoot(false)}
                    onPointerCancel={() => holdShoot(false)}
                    className={`w-14 h-14 rounded-full border-4 text-2xl shadow-[0_4px_0_#01579b] ${
                      shooting ? "bg-[#81D4FA] border-white translate-y-0.5" : "bg-[#29B6F6] border-[#0277BD]"
                    }`}
                  >
                    💦
                  </button>
                  <button
                    type="button"
                    aria-label="出拳"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      punchRef.current = true;
                    }}
                    className="w-14 h-14 rounded-full bg-[#FF7043] border-4 border-[#BF360C] text-2xl shadow-[0_4px_0_#7f2306] active:translate-y-0.5"
                  >
                    👊
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                actionRef.current = true;
              }}
              className={`w-24 h-24 rounded-full border-4 font-black text-white text-lg leading-tight shadow-[0_5px_0_rgba(0,0,0,0.5)] active:translate-y-1 transition-colors ${
                hud.inCar
                  ? "bg-[#E53935] border-[#B71C1C]"
                  : hud.canEnter
                    ? "bg-[#43A047] border-[#1B5E20] animate-pulse"
                    : "bg-[#546E7A] border-[#37474F] opacity-70"
              }`}
            >
              <span className="block text-3xl">{hud.inCar ? "🚶" : "🚗"}</span>
              {hud.inCar ? "下車" : "上車"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
