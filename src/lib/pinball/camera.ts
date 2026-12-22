/**
 * 彈珠台的取景（純函式，方便測試）。兩張檯面都是 400×700 的直條：
 * 直拿時整台放得下；手機橫拿時整台只剩細細一條，所以改成放大檯面、鏡頭上下跟著彈珠。
 */

import { TABLE_H, TABLE_W } from "./pinballPhysics.ts";

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** 檯面外框在檯面上下各佔這麼多（檯面座標） */
export const RIM = 12;
/** 放大後至少要看得到這麼高的檯面，太扁的話球一彈就出畫面 */
const MIN_VISIBLE = 350;
/** 橫向時兩側至少各留這麼寬給按鈕和分數（px） */
const SIDE_MIN = 150;

/** 檯面座標 → 畫面：x·scale + ox、(y − 鏡頭)·scale + oy */
export interface TableView {
  /** 橫向：檯面在中間、按鈕和分數在兩側 */
  wide: boolean;
  /** 檯面放不下，鏡頭要跟著球 */
  follow: boolean;
  scale: number;
  ox: number;
  oy: number;
  /** 鏡頭上緣的範圍（檯面座標） */
  camMin: number;
  camMax: number;
  /** 看得到的檯面高度（檯面座標） */
  visible: number;
}

/**
 * 算出檯面放哪裡、多大。
 * hud、controls 是直向時上下要讓給分數與按鈕的高度（px，不含安全區）；
 * overlap 是檯面最下面可以被按鈕蓋住的高度（檯面座標）。
 */
export function computeTableView(
  w: number,
  h: number,
  insets: Insets,
  hud: number,
  controls: number,
  overlap: number
): TableView {
  const full = TABLE_H + RIM * 2;
  if (w > h) {
    const fit = (h - 8) / full;
    // 平板夠高：整台都看得到就不用動鏡頭
    if (fit * TABLE_W >= w * 0.38) {
      const top = (h - full * fit) / 2 + RIM * fit;
      return { wide: true, follow: false, scale: fit, ox: (w - TABLE_W * fit) / 2, oy: top, camMin: 0, camMax: 0, visible: full };
    }
    const scale = Math.max(fit, Math.min((w * 0.5) / TABLE_W, (w - SIDE_MIN * 2) / TABLE_W, h / MIN_VISIBLE));
    const visible = h / scale;
    return {
      wide: true,
      follow: true,
      scale,
      ox: (w - TABLE_W * scale) / 2,
      oy: 0,
      camMin: -RIM,
      camMax: TABLE_H + RIM - visible,
      visible,
    };
  }
  const top = insets.top + hud;
  const room = h - top - insets.bottom - controls;
  const scale = Math.min((w - 8) / (TABLE_W + 8), room / (full - overlap));
  const used = (full - overlap) * scale;
  return {
    wide: false,
    follow: false,
    scale,
    ox: (w - TABLE_W * scale) / 2,
    oy: top + (room - used) / 2 + RIM * scale,
    camMin: 0,
    camMax: 0,
    visible: full,
  };
}

/** 鏡頭要看的彈珠 */
export interface FollowBall {
  x: number;
  y: number;
  vy: number;
  inLane: boolean;
  /** 在蟲洞裡 */
  warpUntil?: number;
}

export interface Camera {
  /** 畫面最上緣的檯面 y */
  y: number;
  v: number;
  /** 現在跟著哪一顆；換一顆時先滑過去，看得到了才「黏住」 */
  focus: FollowBall | null;
  locked: boolean;
}

/** 球在這個高度以上看檯面頂端、以下看檯面底部（擋板或格子），中間按比例移動 */
const FOLLOW_TOP = 130;
const FOLLOW_BOTTOM = 430;
/** 目標只差這麼一點就不動：球在星球之間小幅彈跳時畫面才不會一直晃 */
const DEAD_ZONE = 26;
const SMOOTH_TIME = 0.16;
/** 球離畫面上下緣至少這麼遠（檯面座標） */
export const BALL_MARGIN = 34;
/** 掉到擋板下面、救不回來的高度 */
const LOST_Y = 668;
/** 別顆球要低這麼多才換過去看，兩顆差不多高時不會換來換去 */
const SWITCH_GAP = 70;

export function createCamera(view: TableView): Camera {
  return { y: view.camMax, v: 0, focus: null, locked: false };
}

/**
 * 該看哪一顆：最靠近擋板的那顆最急。
 * 已經掉下去的、還在蟲洞裡的不看，除非檯面上只剩它。
 */
export function pickFocus<T extends FollowBall>(balls: readonly T[], current: FollowBall | null): T | null {
  const alive = balls.filter((b) => b.y < LOST_Y && b.warpUntil === undefined && !b.inLane);
  const pool = alive.length > 0 ? alive : balls;
  let low: T | null = null;
  for (const b of pool) if (!low || b.y > low.y) low = b;
  const cur = pool.find((b) => b === current);
  if (cur && low && low.y - cur.y < SWITCH_GAP) return cur;
  return low;
}

/** 球在這個位置時鏡頭想停的地方。只看位置、不看方向，擋板附近畫面完全不動 */
export function cameraTarget(ballY: number, view: TableView): number {
  const k = Math.max(0, Math.min(1, (ballY - FOLLOW_TOP) / (FOLLOW_BOTTOM - FOLLOW_TOP)));
  return view.camMin + (view.camMax - view.camMin) * k;
}

export function snapCamera(cam: Camera, view: TableView): void {
  cam.y = view.follow ? Math.max(view.camMin, Math.min(view.camMax, cam.y)) : 0;
  cam.v = 0;
}

/** 每一格呼叫一次：把鏡頭往目標平滑移動，並保證跟著的球不會跑出畫面 */
export function stepCamera(cam: Camera, view: TableView, balls: readonly FollowBall[], dt: number): void {
  if (!view.follow) {
    cam.y = 0;
    return;
  }
  if (dt <= 0) return;
  const ball = pickFocus(balls, cam.focus);
  if (ball !== cam.focus) {
    cam.focus = ball;
    cam.locked = false;
  }

  let want: number;
  if (!ball || (ball.inLane && ball.vy >= 0)) {
    // 沒有球、或在發射軌道等發射／往下滑：看底部的拉桿
    want = view.camMax;
  } else {
    // 稍微往前看一點，抵掉平滑造成的落後
    want = cameraTarget(ball.y + ball.vy * SMOOTH_TIME * 0.7, view);
    const gap = want - cam.y;
    const atEnd = want === view.camMin || want === view.camMax;
    if (!atEnd) want = cam.y + Math.sign(gap) * Math.max(0, Math.abs(gap) - DEAD_ZONE);
  }

  // 臨界阻尼：不會超過頭、也不會抖
  const omega = 2 / SMOOTH_TIME;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cam.y - want;
  const temp = (cam.v + omega * change) * dt;
  cam.v = (cam.v - omega * temp) * decay;
  cam.y = want + (change + temp) * decay;

  if (ball && ball.warpUntil === undefined) {
    const lo = ball.y + BALL_MARGIN - view.visible;
    const hi = ball.y - BALL_MARGIN;
    if (cam.locked) {
      // 球太快、平滑跟不上時直接推著鏡頭走
      if (cam.y < lo || cam.y > hi) {
        cam.y = Math.max(lo, Math.min(hi, cam.y));
        cam.v = ball.vy;
      }
    } else if (cam.y >= lo && cam.y <= hi) cam.locked = true;
  } else cam.locked = false;

  if (cam.y < view.camMin || cam.y > view.camMax) {
    cam.y = Math.max(view.camMin, Math.min(view.camMax, cam.y));
    cam.v = 0;
  }
}

/**
 * 拉桿拉了多少（0～1）。手指從很下面開始拖時，剩下的距離不夠拉到底，
 * 所以把「拉到底」需要的距離縮短到畫面邊緣以內。
 */
export function pullRatio(startY: number, y: number, screenH: number, travel = 120): number {
  const room = Math.max(48, Math.min(travel, screenH - startY - 16));
  return Math.max(0, Math.min(1, (y - startY) / room));
}
