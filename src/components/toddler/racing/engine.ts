/**
 * 一趟比賽：主迴圈、模擬、畫面、聲音和操作都在這裡，跟 React 分開。
 * 畫面上的數字變了才透過 callbacks 告訴 React，每一格都在變的東西不經過 React。
 */
import { audioManager } from "@/lib/audio/AudioManager";
import type { CarDef } from "@/lib/racing/cars";
import { TPS } from "@/lib/racing/constants";
import type { Outcome, PowerKind, RaceEvent, RaceInput, RaceState, TrackDef } from "@/lib/racing/constants";
import { createRace, raceProgress, stepRace } from "@/lib/racing/sim";
import { computeView, roadXAt, scaleAt, xAt, yAt, type Insets, type View } from "@/lib/racing/view";
import { buzz } from "@/lib/utils/haptics";
import {
  createFx,
  createRenderer,
  drawFrame,
  fxCannon,
  fxCoin,
  fxConfetti,
  fxPuff,
  fxRing,
  fxStars,
  stepFx,
  type Renderer,
} from "./render";
import {
  createRaceSound,
  disposeRaceSound,
  playBonk,
  playCoin,
  playFinish,
  playPower,
  playPowerEnd,
  playRest,
  playSlip,
  playSmash,
  playUnlock,
  setEngine,
} from "./sound";

const STEP_MS = 1000 / TPS;
/** 一格最多補幾個 tick（切回來或卡頓時不會一口氣快轉） */
const MAX_STEPS = 4;

/** 撞到、打滑時冒出來的煙的顏色 */
const PUFF_COLOR: Record<string, string> = {
  snowman: "#FFFFFF",
  ice: "#E1F5FE",
  castle: "#F2C97D",
  puddle: "#81D4FA",
  mud: "#8D6E63",
};
const POWER_COLOR: Record<PowerKind, string> = { magnet: "#F2545B", shield: "#29B6F6", boost: "#FFB300", heart: "#F0629B" };
const POWER_WORD: Record<PowerKind, string> = { magnet: "磁鐵！", shield: "保護罩！", boost: "衝啊！", heart: "多一顆心！" };

export interface RaceCallbacks {
  /** 倒數的數字；0 代表「出發！」，null 不顯示 */
  onCount: (n: number | null) => void;
  onCoins: (coins: number) => void;
  onHits: (hits: number) => void;
  onPause: (paused: boolean) => void;
  /** 畫面中間跳出來的一句話（拿到道具、多一顆星…） */
  onCheer: (text: string) => void;
  /** 0～1，開了多遠 */
  onProgress: (p: number) => void;
  onDone: (outcome: Outcome, coins: number) => void;
}

export class RaceEngine {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly race: RaceState;
  private readonly fx = createFx();
  private readonly sound = createRaceSound();
  private readonly input: RaceInput = { steer: 0, targetX: null };
  private readonly held = { left: false, right: false };
  /** 剛按下去的方向：按得比一個 tick 還快也不會漏掉 */
  private tap: -1 | 0 | 1 = 0;
  /** 正在拖車子的手指，其他手指不搶 */
  private finger: number | null = null;
  private readonly events: RaceEvent[] = [];
  private renderer: Renderer | null = null;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private goTicks = 0;
  private afterDone = 0;
  private shown = -1;
  private paused = false;
  private disposed = false;
  /** 金幣要飛去的地方（畫面上金幣格的位置） */
  coinTarget = { x: 0, y: 40 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly track: TrackDef,
    private readonly car: CarDef,
    seed: number,
    private readonly cb: RaceCallbacks
  ) {
    this.ctx = canvas.getContext("2d");
    this.race = createRace(track, seed);
  }

  resize(w: number, h: number, insets: Insets): void {
    if (w === 0 || h === 0 || !this.ctx) return;
    const view = computeView(w, h, Math.min(window.devicePixelRatio || 1, 2), insets);
    this.canvas.width = Math.round(w * view.dpr);
    this.canvas.height = Math.round(h * view.dpr);
    this.renderer = createRenderer(view, this.track.id, this.car);
    drawFrame(this.ctx, this.renderer, this.race, this.fx);
  }

  start(): void {
    this.last = performance.now();
    this.acc = 0;
    if (!this.raf && !this.disposed) this.raf = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    disposeRaceSound(this.sound);
  }

  setPause(pause: boolean): void {
    if (pause === this.paused) return;
    if (pause && this.race.phase !== "racing" && this.race.phase !== "countdown") return;
    this.paused = pause;
    this.cb.onPause(pause);
    if (pause) {
      this.releaseAll();
      setEngine(this.sound, 0, false);
    } else {
      this.start();
    }
  }

  togglePause(): void {
    this.setPause(!this.paused);
  }

  /** 拿到新東西的聲音（結算時） */
  playUnlock(): void {
    playUnlock(this.sound);
  }

  // ---------- 操作 ----------

  /** 左右鍵（螢幕上的或鍵盤）按下、放開 */
  steer(side: "left" | "right", down: boolean): void {
    if (down && !this.held[side]) this.tap = side === "left" ? -1 : 1;
    this.held[side] = down;
    this.syncSteer();
  }

  private syncSteer(): void {
    this.input.steer = ((this.held.right ? 1 : 0) - (this.held.left ? 1 : 0)) as -1 | 0 | 1;
  }

  private releaseAll(): void {
    this.held.left = this.held.right = false;
    this.tap = 0;
    this.finger = null;
    this.input.targetX = null;
    this.syncSteer();
  }

  /** 手指按在路上：車子開到手指指的那裡，拖著走就一直跟著。回傳是不是由這根手指開車 */
  fingerDown(id: number, x: number, y: number): boolean {
    if (this.finger !== null) return false;
    this.finger = id;
    this.pointAt(x, y);
    return true;
  }

  fingerMove(id: number, x: number, y: number): void {
    if (this.finger === id) this.pointAt(x, y);
  }

  fingerUp(id: number): void {
    if (this.finger !== id) return;
    this.finger = null;
    this.input.targetX = null;
  }

  private pointAt(x: number, y: number): void {
    if (this.renderer) this.input.targetX = roadXAt(this.renderer.view, x, y);
  }

  // ---------- 主迴圈 ----------

  private readonly frame = (now: number): void => {
    this.raf = 0;
    if (this.paused || !this.renderer || !this.ctx) return;
    this.acc += Math.min(100, now - this.last);
    this.last = now;
    let steps = 0;
    while (this.acc >= STEP_MS && steps < MAX_STEPS) {
      this.acc -= STEP_MS;
      steps++;
      this.tick(this.renderer.view);
    }
    if (steps === MAX_STEPS) this.acc = 0;
    if (steps > 0) {
      const s = this.race;
      drawFrame(this.ctx, this.renderer, s, this.fx);
      setEngine(this.sound, s.speed / 6, s.phase === "racing" || s.phase === "countdown");
      const p = raceProgress(s);
      if (Math.abs(p - this.shown) > 0.003) {
        this.shown = p;
        this.cb.onProgress(p);
      }
    }
    // 結算出來後再演三秒（彩帶飄完）就停
    if (this.afterDone < TPS * 3) this.raf = requestAnimationFrame(this.frame);
  };

  private tick(view: View): void {
    const { race: s, fx, events, input } = this;
    events.length = 0;
    const tap = this.tap;
    if (tap !== 0) {
      this.tap = 0;
      if (input.steer === 0) input.steer = tap;
    }
    stepRace(s, input, events);
    if (tap !== 0) this.syncSteer();
    stepFx(fx, s.boostTicks > 0);
    if (s.phase === "done") this.afterDone++;
    if (this.goTicks > 0 && --this.goTicks === 0) this.cb.onCount(null);
    for (const e of events) this.handle(e, view);

    const carX = xAt(view, s.carX, 0);
    if (s.phase === "racing" && fx.tick % (s.boostTicks > 0 ? 2 : 6) === 0) {
      // 車尾揚起一點點灰塵，加速時變成火花
      if (s.boostTicks > 0) fxStars(fx, carX, view.carY + 30 * view.k, 1, "#FFCA3A", view.k * 0.7);
      else fxPuff(fx, carX, view.carY + 32 * view.k, "#FFFFFF", 4 * view.k);
    }
    // 過終點後兩邊輪流放彩帶炮
    if (s.phase === "ending" && s.outcome === "finish" && s.phaseTicks % 24 === 4) {
      fxCannon(fx, view, s.phaseTicks % 48 === 4 ? -1 : 1, 26);
      audioManager.pop();
    }
  }

  /** 撞到、吃到的那個東西在畫面上的位置 */
  private at(view: View, x: number, d: number): [number, number, number] {
    return [xAt(view, x, d), yAt(view, d), scaleAt(view, d)];
  }

  private handle(e: RaceEvent, view: View): void {
    const { race: s, fx, sound, cb } = this;
    const { k } = view;
    const carX = xAt(view, s.carX, 0);
    switch (e.type) {
      case "count":
        cb.onCount(e.n);
        audioManager.pop();
        break;
      case "go":
        cb.onCount(0);
        this.goTicks = 40;
        audioManager.chime();
        buzz();
        break;
      case "coin": {
        const [x, y] = this.at(view, e.x, e.y);
        playCoin(sound);
        fxCoin(fx, x, y, this.coinTarget.x, this.coinTarget.y, 36 * k);
        fxStars(fx, x, y, 2, "#FFE07A", k * 0.7);
        buzz();
        cb.onCoins(s.coins);
        // 金幣夠多、多一顆星的那一刻就先告訴小朋友
        if (this.track.starCoins.includes(s.coins)) {
          cb.onCheer("多一顆星星！");
          audioManager.chime();
          fxStars(fx, carX, view.carY, 12, "#FFCA3A", k * 1.3);
        }
        break;
      }
      case "hit": {
        const [x, y] = this.at(view, e.x, e.y);
        playBonk(sound);
        buzz("bump");
        fxStars(fx, x, y, 7, "#FFCA3A", k);
        for (let i = 0; i < 3; i++) fxPuff(fx, x, y, PUFF_COLOR[e.kind] ?? "#BDBDBD", 9 * k);
        cb.onHits(s.hits);
        break;
      }
      case "shieldPop": {
        const [x, y] = this.at(view, e.x, e.y);
        audioManager.bubble();
        fxRing(fx, carX, view.carY, "#81D4FA", 44 * k);
        fxStars(fx, x, y, 5, "#B3E5FC", k);
        break;
      }
      case "smash": {
        const [x, y] = this.at(view, e.x, e.y);
        playSmash(sound);
        buzz();
        fxRing(fx, x, y, "#FFFFFF", 30 * k);
        fxStars(fx, x, y, 10, "#FFB300", k * 1.2);
        break;
      }
      case "slip":
        playSlip(sound);
        for (let i = 0; i < 4; i++) fxPuff(fx, carX, view.carY + 10 * k, PUFF_COLOR[e.kind] ?? "#FFFFFF", 8 * k);
        break;
      case "power":
        playPower(sound, e.kind);
        buzz("success");
        fxRing(fx, carX, view.carY, POWER_COLOR[e.kind], 40 * k);
        fxStars(fx, carX, view.carY, 8, POWER_COLOR[e.kind], k);
        cb.onCheer(POWER_WORD[e.kind]);
        if (e.kind === "heart") cb.onHits(s.hits);
        break;
      case "powerEnd":
        playPowerEnd(sound);
        break;
      case "finish":
        playFinish(sound);
        buzz("success");
        fxConfetti(fx, view.w, 46);
        cb.onCheer("到終點了！");
        break;
      case "rest":
        playRest(sound);
        break;
      case "done":
        cb.onDone(s.outcome ?? "rest", s.coins);
        break;
    }
  }
}
