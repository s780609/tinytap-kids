/**
 * 樂團的角色與樂器：以中心為原點、邊長 100 的向量圖（腳在 y = 50），每一格直接畫在畫布上，
 * 手、耳朵、樂器才能跟著打擊動起來。
 */

type Ctx = CanvasRenderingContext2D;

const INK = "#24305E";

/** 樂手的樣子：punch 是敲下去的力道（1 → 0），sad 是剛漏掉一顆 */
export interface Pose {
  punch: number;
  sad: boolean;
  blink: boolean;
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

/** 預先建好的路徑，每一格重複使用 */
const pathCache = new Map<string, Path2D>();
function shape(ctx: Ctx, d: string, fill: string) {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    pathCache.set(d, p);
  }
  ctx.fillStyle = fill;
  ctx.fill(p);
}

function bar(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** 一對眼睛：打中時瞇成彎彎的、漏掉時垂下來 */
function eyes(ctx: Ctx, y: number, gap: number, r: number, pose: Pose) {
  for (const s of [-1, 1]) {
    const x = s * gap;
    if (pose.punch > 0.35 || pose.blink || pose.sad) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = r * 0.75;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (pose.punch > 0.35) ctx.arc(x, y + r * 0.5, r, Math.PI * 1.1, Math.PI * 1.9);
      else if (pose.sad) {
        ctx.moveTo(x - s * r, y - r * 0.2);
        ctx.lineTo(x + s * r, y + r * 0.7);
      } else {
        ctx.moveTo(x - r, y);
        ctx.lineTo(x + r, y);
      }
      ctx.stroke();
    } else {
      oval(ctx, x, y, r, r * 1.15, INK);
      oval(ctx, x + r * 0.3, y - r * 0.4, r * 0.35, r * 0.35, "#FFFFFF");
    }
  }
}

function cheeks(ctx: Ctx, y: number, gap: number, r = 4) {
  oval(ctx, -gap, y, r, r * 0.7, "rgba(255,120,130,0.55)");
  oval(ctx, gap, y, r, r * 0.7, "rgba(255,120,130,0.55)");
}

// ---------- 樂器 ----------

/** 小鼓：鼓面在 y = -9 */
function drum(ctx: Ctx, punch: number) {
  const dip = punch * 2;
  box(ctx, -28, -8, 56, 28, 7, "#E0454E");
  box(ctx, -28, 12, 56, 8, 4, "#FFCA3A");
  ctx.strokeStyle = "#FFE9A8";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const x = -24 + i * 8;
    if (i === 0) ctx.moveTo(x, 0);
    else ctx.lineTo(x, i % 2 ? 12 : 0);
  }
  ctx.stroke();
  oval(ctx, 0, -8, 28, 9, "#FFCA3A");
  oval(ctx, 0, -9 + dip, 24, 6.5, "#FFFDF6");
}

/** 小鍵盤：press 是 0～1，中間那顆鍵沉下去 */
function keys(ctx: Ctx, press: number) {
  box(ctx, -38, -10, 76, 24, 6, "#5E41BE");
  box(ctx, -38, 9, 76, 7, 3.5, "#432C94");
  for (let i = 0; i < 7; i++) {
    const down = press > 0.2 && (i === 2 || i === 4);
    box(ctx, -33 + i * 9.6, -5 + (down ? 2.5 : 0), 8.4, 14, 2, down ? "#FFE28A" : "#FFFFFF");
  }
  for (const i of [0, 1, 3, 4, 5]) box(ctx, -26.4 + i * 9.6, -5, 5, 8, 1.5, INK);
}

/** 小喇叭：吹嘴在原點，朝右上 */
function trumpet(ctx: Ctx, punch: number) {
  bar(ctx, 0, 0, 30, 0, "#F2A91B", 6);
  ctx.strokeStyle = "#D98C0B";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 0, 20, 12, 6);
  ctx.stroke();
  for (const x of [12, 18, 24]) bar(ctx, x, -2, x, -7, "#FFE28A", 3.4);
  ctx.save();
  ctx.translate(30, 0);
  ctx.scale(1 + punch * 0.25, 1 + punch * 0.35);
  shape(ctx, "M0-3.4C10-4 14-9 18-15v30C14 9 10 4 0 3.4z", "#FFCA3A");
  oval(ctx, 18, 0, 4, 15, "#D98C0B");
  oval(ctx, 18.6, 0, 2.6, 12, "#8F5A05");
  ctx.restore();
  oval(ctx, 0, 0, 3.6, 4.6, "#FFE28A");
}

/** 打擊鈕上的樂器圖 */
export function drawInstrument(ctx: Ctx, lane: number, x: number, y: number, size: number, punch: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  if (lane === 0) {
    ctx.translate(0, 8);
    ctx.scale(1.25, 1.25);
    drum(ctx, punch);
    const lift = (1 - punch) * 10;
    for (const s of [-1, 1]) {
      bar(ctx, s * 30, -26 - lift, s * 6, -12 - lift * 0.4, "#8A5A34", 4.5);
      oval(ctx, s * 6, -12 - lift * 0.4, 4.5, 4.5, "#C48A57");
    }
  } else if (lane === 1) {
    ctx.scale(1.1, 1.35);
    ctx.translate(0, -3);
    keys(ctx, punch);
  } else {
    ctx.scale(1.55, 1.55);
    ctx.rotate(-0.25);
    ctx.translate(-25, 0);
    trumpet(ctx, punch);
  }
  ctx.restore();
}

// ---------- 三位樂手 ----------

function penguin(ctx: Ctx, pose: Pose) {
  oval(ctx, -13, 47, 11, 5, "#FF9A3D");
  oval(ctx, 13, 47, 11, 5, "#FF9A3D");
  shape(ctx, "M0-50C24-50 32-30 32-6 38 20 36 47 0 47-36 47-38 20-32-6-32-30-24-50 0-50z", "#33427F");
  shape(ctx, "M0-8C16-8 25 6 25 24 25 40 14 45 0 45-14 45-25 40-25 24-25 6-16-8 0-8z", "#FFFFFF");
  // 白色的臉
  oval(ctx, -11, -22, 13, 14, "#FFFFFF");
  oval(ctx, 11, -22, 13, 14, "#FFFFFF");
  eyes(ctx, -23, 11, 4.2, pose);
  cheeks(ctx, -14, 18);
  shape(ctx, pose.punch > 0.35 ? "M-8-18h16l-8 13z" : "M-7-18h14l-7 8z", "#FF9A3D");
  ctx.save();
  ctx.translate(0, 31);
  ctx.scale(0.9, 0.9);
  drum(ctx, pose.punch);
  ctx.restore();
  // 翅膀拿鼓棒，敲下去時往下壓
  const up = (1 - pose.punch) * 13;
  for (const s of [-1, 1]) {
    bar(ctx, s * 33, 12 - up * 0.4, s * 8, 21 - up, "#A9713F", 4);
    oval(ctx, s * 8, 21 - up, 4.2, 4.2, "#E0AF78");
    ctx.save();
    ctx.translate(s * 31, 4);
    ctx.rotate(s * (-0.35 - up * 0.03));
    oval(ctx, 0, 7, 7.5, 17, "#28356B");
    ctx.restore();
  }
}

function cat(ctx: Ctx, pose: Pose, time: number) {
  // 尾巴慢慢擺
  ctx.strokeStyle = "#F59A3C";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(24, 38);
  ctx.quadraticCurveTo(48, 28, 40 + Math.sin(time * 2.4) * 6, 2);
  ctx.stroke();
  oval(ctx, 0, 30, 26, 19, "#FFB255");
  oval(ctx, 0, 36, 14, 12, "#FFE9CF");
  shape(ctx, "M-34-16L-30-50-8-38zM34-16L30-50 8-38z", "#FFB255");
  shape(ctx, "M-28-26L-26-42-15-36zM28-26L26-42 15-36z", "#FF9EB0");
  oval(ctx, 0, -14, 36, 29, "#FFB255");
  shape(ctx, "M-5-42h10l-5 14zM-15-39l8-2 1 10zM15-39l-8-2-1 10z", "#EE8E2E");
  oval(ctx, 0, -3, 15, 11, "#FFF1DE");
  eyes(ctx, -16, 16, 5, pose);
  cheeks(ctx, -5, 25, 4.6);
  shape(ctx, "M-4-9h8l-4 5z", "#F0629B");
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (pose.punch > 0.35) {
    ctx.fillStyle = "#B7364E";
    ctx.arc(0, -3, 6, 0, Math.PI);
    ctx.fill();
  } else {
    ctx.arc(-4, -4, 4, 0.2, Math.PI - 0.2);
    ctx.moveTo(7.9, -3.2);
    ctx.arc(4, -4, 4, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(0, 34);
  keys(ctx, pose.punch);
  ctx.restore();
  const lift = (1 - pose.punch) * 5;
  oval(ctx, -14, 27 - lift, 8, 6, "#FFC67E");
  oval(ctx, 14, 27 - (5 - lift) * 0.4, 8, 6, "#FFC67E");
}

function dog(ctx: Ctx, pose: Pose) {
  oval(ctx, 0, 32, 25, 17, "#F6E3C8");
  oval(ctx, -13, 47, 10, 5, "#E8CDA8");
  oval(ctx, 13, 47, 10, 5, "#E8CDA8");
  box(ctx, -20, 14, 40, 7, 3.5, "#3D8BFD");
  oval(ctx, 0, 21, 4.5, 4.5, "#FFCA3A");
  oval(ctx, 0, -14, 33, 30, "#F6E3C8");
  // 眼睛上的一塊花斑
  oval(ctx, 13, -22, 14, 15, "#C98B5A", 0.3);
  // 垂下來的耳朵，吹的時候飛起來
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 28, -30);
    ctx.rotate(s * (-0.15 - pose.punch * 0.7));
    oval(ctx, s * 3, 14, 9.5, 19, "#A66A3E");
    ctx.restore();
  }
  eyes(ctx, -19, 13, 4.6, pose);
  const puff = 4.4 + pose.punch * 5;
  oval(ctx, -11, -3, puff + 3, puff, "#FFFFFF");
  oval(ctx, 11, -3, puff + 3, puff, "#FFFFFF");
  cheeks(ctx, -5, 23, 4.4);
  oval(ctx, 0, -9, 5.5, 4, INK);
  ctx.save();
  ctx.translate(5, 3);
  ctx.rotate(0.1 - pose.punch * 0.45);
  trumpet(ctx, pose.punch);
  ctx.restore();
  oval(ctx, 20, 12 - pose.punch * 8, 7, 6, "#E8CDA8");
}

export function drawMember(
  ctx: Ctx,
  lane: number,
  x: number,
  y: number,
  size: number,
  rot: number,
  pose: Pose,
  time: number
) {
  ctx.save();
  // 以腳為支點搖，才不會像貼紙在轉
  ctx.translate(x, y + size / 2);
  ctx.rotate(rot);
  // 敲下去的瞬間壓扁一點
  ctx.scale((size / 100) * (1 + pose.punch * 0.07), (size / 100) * (1 - pose.punch * 0.07));
  ctx.translate(0, -50);
  if (lane === 0) penguin(ctx, pose);
  else if (lane === 1) cat(ctx, pose, time);
  else dog(ctx, pose);
  ctx.restore();
}

// ---------- 來幫忙的朋友 ----------

const CALM: Pose = { punch: 0, sad: false, blink: false };

const GUEST_ART: Record<string, (ctx: Ctx) => void> = {
  rabbit: (ctx) => {
    for (const s of [-1, 1]) {
      oval(ctx, s * 12, -32, 8, 20, "#F1E8E4", s * 0.15);
      oval(ctx, s * 12, -31, 3.8, 14, "#FFB3C4", s * 0.15);
    }
    oval(ctx, 0, 36, 22, 18, "#F1E8E4");
    oval(ctx, 0, 2, 28, 25, "#FFFAF7");
    eyes(ctx, -1, 11, 4.2, CALM);
    cheeks(ctx, 8, 18);
    shape(ctx, "M-4 5h8l-4 5z", "#F0629B");
    box(ctx, -4, 12, 8, 7, 2, "#FFFFFF");
  },
  frog: (ctx) => {
    oval(ctx, 0, 36, 24, 18, "#4DB86A");
    oval(ctx, 0, 40, 14, 13, "#D9F2C4");
    oval(ctx, -17, -18, 11, 11, "#5CC878");
    oval(ctx, 17, -18, 11, 11, "#5CC878");
    oval(ctx, 0, 2, 32, 23, "#5CC878");
    for (const s of [-1, 1]) {
      oval(ctx, s * 17, -19, 7.5, 7.5, "#FFFFFF");
      oval(ctx, s * 17, -18, 4.2, 4.6, INK);
    }
    cheeks(ctx, 7, 23, 5);
    ctx.strokeStyle = "#1E6B38";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0.35, Math.PI - 0.35);
    ctx.stroke();
  },
  fox: (ctx) => {
    oval(ctx, 0, 36, 22, 18, "#F07F2E");
    oval(ctx, 0, 40, 12, 13, "#FFFFFF");
    shape(ctx, "M-32 0L-30-40-6-20zM32 0L30-40 6-20z", "#F07F2E");
    shape(ctx, "M-26-10L-26-30-14-19zM26-10L26-30 14-19z", "#5B3420");
    shape(ctx, "M-34-4C-30-26 30-26 34-4 28 16 12 26 0 28-12 26-28 16-34-4z", "#F58B3A");
    shape(ctx, "M-33-1C-18-2-6 6 0 16 6 6 18-2 33-1 27 17 12 26 0 28-12 26-27 17-33-1z", "#FFFFFF");
    eyes(ctx, -3, 13, 4.2, CALM);
    oval(ctx, 0, 20, 5, 4, INK);
  },
  panda: (ctx) => {
    oval(ctx, 0, 36, 24, 18, "#34384F");
    oval(ctx, 0, 40, 15, 13, "#FFFFFF");
    oval(ctx, -24, -20, 11, 11, "#34384F");
    oval(ctx, 24, -20, 11, 11, "#34384F");
    oval(ctx, 0, 2, 32, 27, "#FFFFFF");
    oval(ctx, -13, 0, 9, 11, "#34384F", 0.4);
    oval(ctx, 13, 0, 9, 11, "#34384F", -0.4);
    for (const s of [-1, 1]) {
      oval(ctx, s * 12, -1, 4, 4.4, "#FFFFFF");
      oval(ctx, s * 12, 0, 2.4, 2.8, INK);
    }
    oval(ctx, 0, 11, 5, 3.6, INK);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 14, 5, 0.3, Math.PI - 0.3);
    ctx.stroke();
  },
};

/** 每位朋友固定一支函式（給 ArtCanvas 用） */
export function guestDrawer(id: string): (ctx: Ctx) => void {
  return GUEST_ART[id] ?? GUEST_ART.rabbit;
}

export function drawGuest(ctx: Ctx, id: string, x: number, y: number, size: number, rot: number) {
  ctx.save();
  ctx.translate(x, y + size / 2);
  ctx.rotate(rot);
  ctx.scale(size / 100, size / 100);
  ctx.translate(0, -50);
  guestDrawer(id)(ctx);
  ctx.restore();
}
