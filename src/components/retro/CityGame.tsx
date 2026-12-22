"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ToyButton } from "@/components/ui/kit";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { consumeTicks } from "@/lib/tank/sim";
import { mergeAxis } from "@/lib/raiden/stick";
import { DISTRICT_NAMES, districtAt } from "@/lib/city/map";
import { STATIONS } from "@/lib/city/radio";
import { outfitOf, ownCarOf, type CitySave } from "@/lib/city/shop";
import {
  CAR_SPECS,
  DELIVERY_STOPS,
  GARAGE_COST,
  clockHour,
  createGame,
  findCar,
  parkOwnCar,
  step,
  suggestSpot,
  type CarKind,
  type GameEvent,
  type GameState,
  type HintCode,
  type MissionKind,
} from "@/lib/city/sim";
import { buzz } from "@/lib/utils/haptics";
import { CityKeys, CityMission, CityStatus, HUD0, MiniMap, RadioButton, type Hud, type MissionHud } from "./CityHud";
import CityMap from "./CityMap";
import CityMenu from "./CityMenu";
import CityShop from "./CityShop";
import { TopSheet } from "./RetroMenu";
import { PauseButton, PauseCard } from "./RetroOverlays";
import Stick from "./Stick";
import { createCityAudio, honk } from "./cityAudio";
import { BagIcon } from "./cityIcons";
import { buildMinimap, drawMinimap, type Guide } from "./cityMapRender";
import { drawGame, updateCamera, updateFx, type Camera, type Fx } from "./cityRender";
import { bestStore, recordsStore, saveStore } from "./cityStores";

const KEY_X: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const KEY_Y: Record<string, number> = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 };
const ACTION_KEYS = new Set(["KeyE", "KeyF", "Enter"]);
const HORN_KEYS = new Set(["KeyH", "KeyQ"]);
const PUNCH_KEYS = new Set(["KeyJ", "KeyZ"]);
const SHOOT_KEYS = new Set(["KeyK", "KeyX"]);
const BRAKE_KEYS = new Set(["Space", "ShiftLeft", "ShiftRight"]);
const JOB_KEYS = new Set(["KeyT"]);
const RADIO_KEYS = new Set(["KeyR"]);

const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
/** 開到自己選的地方多近算到了 */
const ARRIVE = 90;
/** 離警察局這麼遠，才把不見的車補停回去（不會在眼前突然冒出來） */
const REPARK_DIST = 900;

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
  needCar: "開車過來才能接這份工作",
  garageWalk: "把車開進來，可以修車、換顏色",
  garagePolice: "警車太顯眼了，不能噴漆",
  garageWatched: "警察就在旁邊看著！先甩開他們",
  garageCash: `錢不夠，修車噴漆要 $${GARAGE_COST}`,
  needTaxi: "坐上計程車才能載客",
  busy: "先把手上的工作做完",
};

const MISSION_START: Record<MissionKind, string> = {
  taxi: "開始載客！跟著黃色箭頭去接客人",
  delivery: `快遞工作！把 ${DELIVERY_STOPS} 個包裹送到黃色光圈`,
  race: "計時賽！衝過每一個黃色檢查點",
};

function sameMission(a: MissionHud | null, b: MissionHud | null): boolean {
  if (!a || !b) return a === b;
  return a.kind === b.kind && a.phase === b.phase && a.secs === b.secs && a.done === b.done && a.earned === b.earned;
}

/** 暫停時蓋在上面的東西；null 是遊戲進行中 */
type Overlay = "pause" | "map" | "shop" | null;

export default function CityGame() {
  const { settings } = useSettings();
  const [screen, setScreen] = useState<"title" | "play">("title");
  const [hud, setHud] = useState<Hud>(HUD0);
  const [message, setMessage] = useState<string | null>(null);
  /** 這一局的城市與整張小地圖（給大地圖畫） */
  const [run, setRun] = useState<{ game: GameState; img: HTMLCanvasElement } | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [area, setArea] = useState<string | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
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
  const radioRef = useRef(0);
  const overlayRef = useRef<Overlay>(null);
  /** 自己在地圖上選的地方 */
  const guideRef = useRef<Guide | null>(null);
  /** 暫停時畫面不動就不重畫；大小變了、換衣服了才補畫一次 */
  const dirtyRef = useRef(true);
  const areaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shotSoundRef = useRef(0);
  const accRef = useRef(0);
  /** 現在停在警察局的是哪一台（換衣服時不用重停） */
  const shopCarRef = useRef<string | null>(null);
  const hudRef = useRef<Hud>(HUD0);
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const say = useCallback((text: string, ms = 1800) => {
    setMessage(text);
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setMessage(null), ms);
  }, []);

  /** 收音機換台：一台一台轉，最後是關掉 */
  const cycleRadio = useCallback(() => {
    const next = radioRef.current + 1 >= STATIONS.length ? -1 : radioRef.current + 1;
    radioRef.current = next;
    setRadio(next);
    say(next < 0 ? "收音機關掉了" : STATIONS[next].name, 1200);
  }, [say]);

  const goOverlay = useCallback((o: Overlay) => {
    if (o !== null) {
      // 手指可能還按著：回來時不要自己一直跑、一直噴水
      stickRef.current = { dx: 0, dy: 0 };
      brakeRef.current = false;
      shootRef.current = false;
      keysRef.current.clear();
    }
    overlayRef.current = o;
    dirtyRef.current = true;
    setOverlay(o);
  }, []);

  const goGuide = useCallback((g: Guide | null) => {
    guideRef.current = g;
    setGuide(g);
  }, []);

  const start = async () => {
    await audioManager.resume();
    audioManager.chipJingle("stageStart");
    const g = createGame((Date.now() >>> 0) || 1, { cash: saveStore.get().cash, car: ownCarOf(saveStore.get()) });
    gameRef.current = g;
    shopCarRef.current = saveStore.get().car;
    camRef.current = { x: g.player.x, y: g.player.y, zoom: 1.45 };
    fxRef.current = [];
    const img = buildMinimap(g);
    miniImgRef.current = img;
    setRun({ game: g, img });
    accRef.current = 0;
    hudRef.current = { ...HUD0, cash: g.cash };
    setHud(hudRef.current);
    goGuide(null);
    goOverlay(null);
    setScreen("play");
    say("走到車子旁邊按「上車」", 2600);
  };

  const toMenu = () => {
    gameRef.current = null;
    setMessage(null);
    setArea(null);
    goOverlay(null);
    setScreen("title");
  };

  const pickGuide = (g: Guide | null) => {
    goGuide(g);
    goOverlay(null);
    if (g) say("跟著箭頭走！", 1600);
  };

  /** 暫停時買了東西：錢、車子馬上算進遊戲裡 */
  const onShop = (next: CitySave) => {
    const g = gameRef.current;
    if (!g) return;
    const own = ownCarOf(next);
    g.cash = next.cash;
    if (own && own.id !== shopCarRef.current) parkOwnCar(g, own);
    shopCarRef.current = own?.id ?? null;
    dirtyRef.current = true;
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
        m.width = Math.round(m.clientWidth * dpr);
        m.height = m.width;
      }
      dirtyRef.current = true;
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
          if (e.power > 110) buzz("bump");
          for (let i = 0; i < Math.min(14, e.power / 12); i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 60 + Math.random() * 120;
            fx.push({ kind: "spark", x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, max: 0.35 });
          }
          break;
        case "coin":
          audioManager.chip(e.value >= 50 ? "medal" : "powerGet");
          fx.push({ kind: "text", x: e.x, y: e.y - 10, vx: 0, vy: -40, life: 0.9, max: 0.9, text: `+$${e.value}`, color: e.value >= 50 ? "#80F5FF" : "#FFEB3B" });
          break;
        case "enter":
          audioManager.chip("pause");
          say(e.kind === "police" ? "開警車！小心被追" : `坐上${CAR_NAMES[e.kind]}了！`, 1400);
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
          buzz("bump");
          say("哎唷！走路要看車", 1400);
          break;
        case "wanted":
          audioManager.chipJingle("warning");
          say(`通緝 ${e.level} 顆星，警察來了！`, 2000);
          break;
        case "calm":
          audioManager.chip("life");
          say(e.level === 0 ? "甩掉警察了！" : `通緝剩 ${e.level} 顆星`, 1800);
          break;
        case "busted":
          audioManager.chipJingle("gameOver");
          buzz("bump");
          say(e.fine > 0 ? `被警察抓到了！罰 $${e.fine}` : "被警察抓到了！", 2600);
          break;
        case "free":
          {
            const own = ownCarOf(saveStore.get());
            if (own) parkOwnCar(g, own);
          }
          say("從警察局重新出發", 1600);
          break;
        case "wreck":
          audioManager.chip("boomL");
          if (e.withPlayer) buzz("bump");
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
          say(e.on ? "鳴笛！大家讓一讓" : "鳴笛關掉了", 1200);
          break;
        case "donut":
          audioManager.chip("life");
          fx.push({ kind: "text", x: e.x, y: e.y - 10, vx: 0, vy: -40, life: 1, max: 1, text: "真好吃！", color: "#FFFFFF" });
          say(e.level === 0 ? "警察吃了甜甜圈，不追你了" : "警察吃了甜甜圈，通緝少一顆星", 2000);
          break;
        case "heli":
          audioManager.chipJingle("warning");
          say("直升機出動了！", 2200);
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
            buzz("success");
            fx.push({ kind: "text", x: e.x, y: e.y - 16, vx: 0, vy: -36, life: 1.3, max: 1.3, text: `+$${e.pay}`, color: "#76FF03" });
          } else audioManager.chip("powerAppear");
          if (e.kind === "taxi") say(e.pay > 0 ? `收到車資 $${e.pay}！下一位客人在等` : "客人上車了！送到黃色光圈", 2200);
          else if (e.kind === "delivery" && e.done < e.total) say(`送到了！還有 ${e.total - e.done} 個包裹`, 1800);
          break;
        case "missionEnd": {
          if (e.reason === "busted") break;
          const rec = { ...recordsStore.get() };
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
            recordsStore.save(rec);
            buzz("success");
            audioManager.chipJingle("stageClear");
            const tail = newRecord ? "　新紀錄！" : "";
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
        }
        if (prev.cash !== next.cash) {
          // 錢留到下次玩
          saveStore.save({ ...saveStore.get(), cash: next.cash });
          if (next.cash > bestStore.get()) bestStore.save(next.cash);
        }
        if (prev.district !== next.district) {
          // 開進另一區：跳出區名
          setArea(DISTRICT_NAMES[next.district]);
          if (areaTimerRef.current) clearTimeout(areaTimerRef.current);
          areaTimerRef.current = setTimeout(() => setArea(null), 2600);
        }
        hudRef.current = next;
        setHud(next);
      }
    };

    const audio = createCityAudio();
    const onVisibility = () => {
      if (!document.hidden) return;
      audio.silence();
      if (overlayRef.current === null) goOverlay("pause");
    };
    document.addEventListener("visibilitychange", onVisibility);

    /** 現在箭頭要帶去哪裡：自己選的優先，其次是推薦的地點；開到了就收掉 */
    const currentGuide = (g: GameState): Guide | null => {
      const own = guideRef.current;
      if (own) {
        const at = findCar(g, g.player.car) ?? g.player;
        if (overlayRef.current === null && Math.hypot(own.x - at.x, own.y - at.y) < ARRIVE) {
          goGuide(null);
          if (!own.spot) say("到了！", 1400);
        }
        return own;
      }
      const sp = g.map.spots[suggestSpot(g)];
      return sp ? { x: sp.x, y: sp.y, spot: sp.kind, picked: false } : null;
    };

    /** 自己的車撞壞被收走了，等玩家走遠再停一台新的 */
    const keepOwnCar = (g: GameState) => {
      const own = ownCarOf(saveStore.get());
      if (!own || findCar(g, g.ownCar)) return;
      const at = findCar(g, g.player.car) ?? g.player;
      if (Math.hypot(at.x - g.map.station.x, at.y - g.map.station.y) > REPARK_DIST) parkOwnCar(g, own);
    };

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const g = gameRef.current;
      if (!g) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      const paused = overlayRef.current !== null;
      if (paused) {
        if (!dirtyRef.current) return;
        audio.silence();
      }
      dirtyRef.current = false;
      const { steps, acc } = consumeTicks(accRef.current, paused ? 0 : dt);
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
      if (!paused) {
        if (g.tick % 120 < steps) keepOwnCar(g);
        audio.update(g, now, radioRef.current);
        updateCamera(camRef.current, g, dt);
        fxRef.current = updateFx(fxRef.current, g, dt);
      }
      const guide = currentGuide(g);

      const { w, h, dpr } = sizeRef.current;
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx && w > 0) drawGame(ctx, g, camRef.current, fxRef.current, w, h, dpr, now / 1000, outfitOf(saveStore.get()), guide);
      const mini = miniRef.current;
      const mctx = mini?.getContext("2d");
      if (mini && mctx && miniImgRef.current) drawMinimap(mctx, g, miniImgRef.current, mini.width / dpr, dpr, now / 1000, guide);
    };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (PAUSE_KEYS.has(e.code)) {
        if (!e.repeat) goOverlay(overlayRef.current === null ? "pause" : null);
        return;
      }
      if (overlayRef.current !== null) return;
      if (e.code === "KeyM") {
        if (!e.repeat) goOverlay("map");
        return;
      }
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
      audio.dispose();
    };
  }, [screen, say, cycleRadio, goOverlay, goGuide]);

  useEffect(
    () => () => {
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
      if (areaTimerRef.current) clearTimeout(areaTimerRef.current);
    },
    []
  );

  return (
    <div
      ref={wrapperRef}
      className="fixed inset-0 select-none overflow-hidden bg-[#2d3036]"
      style={{ touchAction: "none", WebkitTouchCallout: "none", zIndex: overlay === "pause" ? 50 : undefined }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {screen === "title" && <CityMenu onStart={() => void start()} />}

      {screen === "play" && (
        <>
          <CityStatus hud={hud} />
          {!overlay && <PauseButton onPause={() => goOverlay("pause")} />}
          <MiniMap canvasRef={miniRef} onOpen={() => goOverlay("map")} />
          {hud.inCar && <RadioButton on={radio >= 0} onPress={cycleRadio} />}

          {hud.mission && (
            <div className="city-mission">
              <CityMission m={hud.mission} />
            </div>
          )}
          <div className="city-notes" role="status">
            {area && <span className="animate-bounce-in rounded-full bg-[#2163C9]/90 px-4 py-1 text-lg text-white shadow">{area}</span>}
            {message && <span className="animate-bounce-in rounded-2xl bg-[#14173f]/85 px-4 py-2 text-lg leading-snug text-white shadow-lg text-balance">{message}</span>}
          </div>

          {hud.busted && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/40">
              <div className="animate-bounce-in rounded-3xl bg-[#2163C9] px-8 py-5 text-3xl font-black text-white ring-4 ring-[#F2545B]">被抓到了！</div>
            </div>
          )}

          <Stick
            className="city-stick"
            onMove={(dx, dy) => {
              stickRef.current = overlayRef.current === null ? { dx, dy } : { dx: 0, dy: 0 };
            }}
          />
          <CityKeys
            hud={hud}
            onAction={() => {
              actionRef.current = true;
            }}
            onHorn={() => {
              hornRef.current = true;
            }}
            onPunch={() => {
              punchRef.current = true;
            }}
            onJob={() => {
              jobRef.current = true;
            }}
            onBrake={(on) => {
              brakeRef.current = on;
            }}
            onShoot={(on) => {
              shootRef.current = on;
            }}
          />

          {overlay === "pause" && (
            <PauseCard onResume={() => goOverlay(null)} onMenu={toMenu}>
              <ToyButton tone="orange" onClick={() => goOverlay("shop")} className="mt-3">
                <BagIcon size={26} />
                衣服和車
              </ToyButton>
            </PauseCard>
          )}
          {overlay === "shop" && (
            <TopSheet title={`商店　$${hud.cash}`} wide onClose={() => goOverlay("pause")}>
              <CityShop onChange={onShop} />
            </TopSheet>
          )}
          {overlay === "map" && run && (
            <CityMap game={run.game} img={run.img} guide={guide} onPick={pickGuide} onClose={() => goOverlay(null)} />
          )}
        </>
      )}
    </div>
  );
}
