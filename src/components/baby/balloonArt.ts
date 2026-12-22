import {
  PALETTE,
  PARTY_TICKS,
  RAINBOW_COLORS,
  critterTilt,
  groundY,
  hillY,
  hopOffset,
  maxInflate,
  worldRainbow,
  type Balloon,
  type Particle,
  type World,
} from "@/lib/balloons/sim";
import { rainbowPoint } from "@/lib/balloons/rainbow";
import type { Sky } from "@/lib/balloons/sky";

/**
 * 氣球點點樂的 Canvas 繪圖：天空、雲、草地、各種氣球、粒子、慢慢長出來的彩虹。
 */

const TAU = Math.PI * 2;

/** 用編號算出固定的偽亂數（星星的位置每一格都一樣，不用存） */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function drawSky(ctx: CanvasRenderingContext2D, world: World, sky: Sky) {
  const { w, h, tick } = world;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, sky.top);
  gradient.addColorStop(1, sky.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  if (sky.night > 0.05) {
    ctx.fillStyle = "#FFFFFF";
    for (let i = 0; i < 36; i++) {
      const twinkle = 0.55 + 0.45 * Math.sin(tick * 0.04 + i * 1.7);
      ctx.globalAlpha = sky.night * twinkle;
      ctx.beginPath();
      ctx.arc(hash(i) * w, hash(i + 50) * h * 0.75, 1 + hash(i + 99) * 1.8, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 太陽或月亮沿著弧線走過天空
  const bodyX = w * (0.08 + 0.84 * sky.arc);
  const bodyY = h * (0.34 - 0.24 * Math.sin(sky.arc * Math.PI));
  const bodyR = Math.min(w, h) * 0.085;
  if (sky.body === "sun") {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#FFF59D";
    ctx.beginPath();
    ctx.arc(bodyX, bodyY, bodyR * (1.5 + 0.08 * Math.sin(tick * 0.05)), 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#FFE082";
    ctx.beginPath();
    ctx.arc(bodyX, bodyY, bodyR, 0, TAU);
    ctx.fill();
  } else {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(bodyX, bodyY, bodyR * 1.45, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#FFFDE7";
    ctx.beginPath();
    ctx.arc(bodyX, bodyY, bodyR * 0.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(176,190,197,0.5)";
    ctx.beginPath();
    ctx.arc(bodyX - bodyR * 0.3, bodyY - bodyR * 0.2, bodyR * 0.18, 0, TAU);
    ctx.arc(bodyX + bodyR * 0.25, bodyY + bodyR * 0.3, bodyR * 0.13, 0, TAU);
    ctx.fill();
  }

  // 慢慢飄的雲
  ctx.fillStyle = "#FFFFFF";
  ctx.globalAlpha = 0.85 - sky.night * 0.55;
  for (let i = 0; i < 3; i++) {
    const span = w + 240;
    const cx = ((hash(i + 7) * span + tick * (0.12 + i * 0.05)) % span) - 120;
    const cy = h * (0.13 + i * 0.11);
    const s = Math.min(w, h) * (0.07 + i * 0.012);
    ctx.beginPath();
    ctx.arc(cx - s, cy, s * 0.7, 0, TAU);
    ctx.arc(cx, cy - s * 0.35, s, 0, TAU);
    ctx.arc(cx + s * 1.05, cy, s * 0.75, 0, TAU);
    ctx.rect(cx - s, cy - s * 0.1, s * 2.05, s * 0.8);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** 草地上的小花（位置固定，跟著畫面寬度排） */
const FLOWERS = ["#F2545B", "#FFFFFF", "#FFCA3A", "#8465E8", "#F0629B"];

function drawGround(ctx: CanvasRenderingContext2D, world: World, sky: Sky) {
  const { w, h } = world;
  const top = hillY(world);
  // 後面一座淺色的山坡，前面才是小動物站的草地
  const hills: [string, number, number][] = [
    ["#9BD07A", top + 4, w * 0.75],
    ["#7CC35B", top + (groundY(world) - top) * 0.45, w * 0.2],
  ];
  for (const [color, y, peak] of hills) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, y + 8);
    ctx.quadraticCurveTo(peak, y - 26, w, y + 8);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
  const count = Math.min(16, Math.round(w / 48));
  const low = groundY(world);
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.2 + hash(i + 3) * 0.6) / count) * w;
    const y = low - 6 + hash(i + 31) * Math.max(8, h - world.bottom - low - 4);
    ctx.fillStyle = FLOWERS[i % FLOWERS.length];
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5 + i;
      ctx.moveTo(x + Math.cos(a) * 3.4 + 2.6, y + Math.sin(a) * 3.4);
      ctx.arc(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.6, 0, TAU);
    }
    ctx.fill();
    ctx.fillStyle = "#FFF3CC";
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, TAU);
    ctx.fill();
  }
  if (sky.night > 0) {
    ctx.fillStyle = `rgba(27,37,80,${sky.night * 0.45})`;
    ctx.fillRect(0, top - 10, w, h - top + 10);
  }
}

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? outer : inner;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 氣球本體的輪廓（以氣球中心為原點），回傳底部打結處的 y */
function bodyPath(ctx: CanvasRenderingContext2D, b: Balloon): number {
  const r = b.r;
  ctx.beginPath();
  if (b.kind === "star") {
    starPath(ctx, 0, 0, r * 1.2, r * 0.68, 0);
    return r * 0.64;
  }
  switch (b.shape) {
    case "oval":
      ctx.ellipse(0, 0, r * 0.68, r * 1.12, 0, 0, TAU);
      return r * 1.12;
    case "heart":
      ctx.moveTo(0, r);
      ctx.bezierCurveTo(-r * 1.55, r * 0.05, -r * 0.95, -r * 1.25, 0, -r * 0.5);
      ctx.bezierCurveTo(r * 0.95, -r * 1.25, r * 1.55, r * 0.05, 0, r);
      return r;
    case "bear":
      ctx.ellipse(0, 0, r * 0.92, r, 0, 0, TAU);
      ctx.moveTo(-r * 0.3, -r * 0.74);
      ctx.arc(-r * 0.64, -r * 0.74, r * 0.34, 0, TAU);
      ctx.moveTo(r * 0.98, -r * 0.74);
      ctx.arc(r * 0.64, -r * 0.74, r * 0.34, 0, TAU);
      return r;
    case "bunny":
      ctx.ellipse(0, 0, r * 0.9, r, 0, 0, TAU);
      ctx.moveTo(-r * 0.2, -r * 1.2);
      ctx.ellipse(-r * 0.42, -r * 1.2, r * 0.22, r * 0.6, -0.15, 0, TAU);
      ctx.moveTo(r * 0.64, -r * 1.2);
      ctx.ellipse(r * 0.42, -r * 1.2, r * 0.22, r * 0.6, 0.15, 0, TAU);
      return r;
    default:
      ctx.ellipse(0, 0, r * 0.88, r, 0, 0, TAU);
      return r;
  }
}

function drawFace(ctx: CanvasRenderingContext2D, r: number, sleepy: boolean) {
  ctx.fillStyle = "rgba(60,40,40,0.75)";
  ctx.strokeStyle = "rgba(60,40,40,0.75)";
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.lineCap = "round";
  if (sleepy) {
    // 瞇瞇眼
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * r * 0.32, -r * 0.08, r * 0.13, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.1, r * 0.08, 0, TAU);
    ctx.arc(r * 0.3, -r * 0.1, r * 0.08, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, r * 0.1, r * 0.2, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.arc(-r * 0.52, r * 0.15, r * 0.13, 0, TAU);
  ctx.arc(r * 0.52, r * 0.15, r * 0.13, 0, TAU);
  ctx.fill();
}

function drawBalloon(ctx: CanvasRenderingContext2D, world: World, b: Balloon) {
  const r = b.r;
  const color = b.kind === "star" ? "#FFCA28" : PALETTE[b.color];
  let x = b.x;
  const y = b.y;
  let squash = 1;
  if (b.holder !== null) {
    // 吹得越大抖得越厲害，快爆了
    const level = r / maxInflate(world);
    x += Math.sin(world.tick * 1.3) * level * level * 4;
    squash = 1 + Math.sin(world.tick * 0.5) * 0.04 * level;
  }

  ctx.save();
  ctx.translate(x, y);
  // 跟著左右擺動稍微歪一下
  ctx.rotate(b.holder === null ? Math.cos(b.swayPhase + b.age * b.swaySpeed) * 0.07 : 0);
  ctx.scale(squash, 1 / squash);

  // 線（禮物氣球的線下面吊著禮物盒）
  const knotY = bodyPath(ctx, b);
  const stringLen = b.kind === "gift" ? r * 0.9 : r * 1.3;
  const wiggle = Math.sin(b.age * 0.07 + b.id) * r * 0.18;
  ctx.strokeStyle = "rgba(120,120,120,0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, knotY + r * 0.1);
  ctx.quadraticCurveTo(wiggle, knotY + stringLen * 0.5, 0, knotY + stringLen);
  ctx.stroke();

  if (b.kind === "gift") {
    const box = r * 0.62;
    const top = knotY + stringLen;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(-box / 2, top, box, box * 0.85);
    ctx.fillStyle = "#EC407A";
    ctx.fillRect(-box * 0.1, top, box * 0.2, box * 0.85);
    ctx.fillRect(-box / 2, top + box * 0.3, box, box * 0.18);
    ctx.beginPath();
    ctx.arc(-box * 0.16, top - box * 0.04, box * 0.15, 0, TAU);
    ctx.arc(box * 0.16, top - box * 0.04, box * 0.15, 0, TAU);
    ctx.fill();
  }

  // 本體
  bodyPath(ctx, b);
  ctx.fillStyle = color;
  ctx.fill();

  if (b.kind === "rainbow") {
    ctx.save();
    ctx.clip();
    const band = (r * 2) / RAINBOW_COLORS.length;
    RAINBOW_COLORS.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(-r, -r + i * band, r * 2, band + 1);
    });
    ctx.restore();
  }

  // 右下角暗一點，看起來圓鼓鼓的
  bodyPath(ctx, b);
  // 兔子耳朵很長，漸層也要拉長，不然耳朵會整支黑掉
  const reach = b.shape === "bunny" ? 2.3 : b.shape === "bear" ? 1.7 : 1.3;
  const shade = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.3, 0, 0, r * reach);
  shade.addColorStop(0, "rgba(255,255,255,0.22)");
  shade.addColorStop(0.45, "rgba(255,255,255,0)");
  shade.addColorStop(1, "rgba(36,48,94,0.28)");
  ctx.fillStyle = shade;
  ctx.fill();

  // 打結的小三角
  ctx.fillStyle = b.kind === "rainbow" ? RAINBOW_COLORS[RAINBOW_COLORS.length - 1] : color;
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, knotY - 1);
  ctx.lineTo(r * 0.1, knotY - 1);
  ctx.lineTo(r * 0.14, knotY + r * 0.14);
  ctx.lineTo(-r * 0.14, knotY + r * 0.14);
  ctx.closePath();
  ctx.fill();

  if (b.shape === "bear" || b.shape === "bunny") drawFace(ctx, r, false);
  if (b.kind === "mama") drawFace(ctx, r, true);

  // 反光
  ctx.fillStyle = "rgba(255,255,255,0.38)";
  ctx.beginPath();
  if (b.kind === "star") ctx.ellipse(-r * 0.2, -r * 0.25, r * 0.14, r * 0.22, -0.4, 0, TAU);
  else ctx.ellipse(-r * 0.36, -r * 0.42, r * 0.16, r * 0.26, -0.45, 0, TAU);
  ctx.fill();

  if (b.kind === "star" || b.kind === "rainbow") {
    // 特別的氣球旁邊有小星星一閃一閃
    ctx.fillStyle = "#FFFFFF";
    for (let i = 0; i < 3; i++) {
      const angle = b.age * 0.03 + (i * TAU) / 3;
      const twinkle = 0.5 + 0.5 * Math.sin(b.age * 0.15 + i * 2);
      ctx.globalAlpha = twinkle;
      starPath(ctx, Math.cos(angle) * r * 1.45, Math.sin(angle) * r * 1.45, r * 0.16, r * 0.07, angle);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  // 還沒輪到它出發
  if (p.life < 0) return;
  const t = p.life / p.maxLife;
  ctx.fillStyle = p.color;
  if (p.kind === "ring") {
    ctx.globalAlpha = (1 - t) * 0.7;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 4 * (1 - t) + 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.6 + t * 2.4), 0, TAU);
    ctx.stroke();
  } else if (p.kind === "mote") {
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 0.5, 0, TAU);
    ctx.fill();
  } else if (p.kind === "star") {
    ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
    starPath(ctx, p.x, p.y, p.size, p.size * 0.45, p.rot);
    ctx.fill();
  } else if (p.kind === "confetti") {
    ctx.globalAlpha = Math.min(1, (1 - t) * 3);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    // 紙片翻面：寬度跟著轉
    ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size * Math.abs(Math.cos(p.rot * 1.7)) + 1, p.size * 0.6);
    ctx.restore();
  } else {
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, TAU);
    ctx.fill();
  }
}

/** 還在往下飄的小動物頭上的降落傘（小動物本身是疊在 Canvas 上面的 SVG） */
function drawParachutes(ctx: CanvasRenderingContext2D, world: World) {
  for (const c of world.critters) {
    if (c.state !== "fall") continue;
    const cx = c.x;
    const top = c.y - c.size * 1.25;
    const span = c.size * 0.75;
    ctx.strokeStyle = "rgba(120,120,120,0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const dx of [-span, 0, span]) {
      ctx.moveTo(cx + dx, top + span * 0.15);
      ctx.lineTo(cx + dx * 0.25, c.y - c.size * 0.35);
    }
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = RAINBOW_COLORS[(c.id + i * 2) % RAINBOW_COLORS.length];
      ctx.beginPath();
      ctx.moveTo(cx, top + span * 0.15);
      ctx.arc(cx, top + span * 0.15, span, Math.PI + (i * Math.PI) / 4, Math.PI + ((i + 1) * Math.PI) / 4);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawSweep(ctx: CanvasRenderingContext2D, world: World) {
  const sweep = world.sweep;
  if (!sweep) return;
  const fadeOut = Math.max(0, Math.min(1, (sweep.max * 1.15 - sweep.radius) / (sweep.max * 0.3)));
  const band = Math.max(6, world.base * 0.2);
  ctx.lineWidth = band + 1;
  ctx.globalAlpha = 0.75 * fadeOut;
  RAINBOW_COLORS.forEach((color, i) => {
    const radius = sweep.radius - i * band;
    if (radius <= 0) return;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(sweep.x, sweep.y, radius, 0, TAU);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

/**
 * 天上的彩虹就是進度：還沒長到的地方是一條淡淡的白影子，戳一顆長一段；
 * 滿了整道變亮，慶祝完淡掉。畫在氣球後面，不會擋到要戳的東西。
 */
function drawRainbow(ctx: CanvasRenderingContext2D, world: World, sky: Sky) {
  const arc = worldRainbow(world);
  const { cx, cy, rx, ry, band } = arc;
  const party = world.party > 0;
  const glow = party ? 0.5 + 0.5 * Math.sin(world.tick * 0.2) : 0;
  const total = band * RAINBOW_COLORS.length;

  ctx.lineCap = "butt";
  ctx.strokeStyle = "#FFFFFF";
  ctx.globalAlpha = 0.34 - sky.night * 0.22;
  ctx.lineWidth = total;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - total / 2, ry - total / 2, 0, Math.PI, TAU);
  ctx.stroke();

  if (world.rainbow > 0.004) {
    const end = Math.PI * (1 + world.rainbow);
    ctx.globalAlpha = party ? Math.min(1, world.party / 40) : 0.82;
    if (party) {
      // 慶祝時外面多一圈亮光
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.35 * glow})`;
      ctx.lineWidth = total + band * 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx - total / 2, ry - total / 2, 0, Math.PI, end);
      ctx.stroke();
    }
    ctx.lineWidth = band + 0.8;
    RAINBOW_COLORS.forEach((color, i) => {
      const inset = band * (i + 0.5);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx - inset, ry - inset, 0, Math.PI, end);
      ctx.stroke();
    });
    // 尖端一顆亮晶晶的星星，看得出來它正在往前長
    if (!party) {
      const tip = rainbowPoint(arc, world.rainbow, total / 2);
      const r = band * (2.6 + 0.4 * Math.sin(world.tick * 0.12));
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#FFFFFF";
      starPath(ctx, tip.x, tip.y, r * 1.25, r * 0.62, world.tick * 0.01);
      ctx.fill();
      ctx.fillStyle = "#FFCA3A";
      starPath(ctx, tip.x, tip.y, r, r * 0.5, world.tick * 0.01);
      ctx.fill();
    } else {
      // 光點沿著整道彩虹跑過去
      ctx.fillStyle = "#FFFFFF";
      for (let i = 0; i < 6; i++) {
        const t = (((PARTY_TICKS - world.party) / PARTY_TICKS) * 1.4 + i / 6) % 1;
        const p = rainbowPoint(arc, t, band * (1 + ((i * 2.3) % 5)));
        starPath(ctx, p.x, p.y, band * 0.9, band * 0.35, world.tick * 0.05 + i);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** 畫一整格畫面（ctx 的座標已經是 CSS px） */
export function drawScene(ctx: CanvasRenderingContext2D, world: World, sky: Sky) {
  drawSky(ctx, world, sky);
  drawRainbow(ctx, world, sky);
  drawSweep(ctx, world);
  drawParachutes(ctx, world);
  for (const b of world.balloons) if (b.holder === null) drawBalloon(ctx, world, b);
  // 氣球從草地後面升起來；手指正在吹的那顆在最前面
  drawGround(ctx, world, sky);
  for (const b of world.balloons) if (b.holder !== null) drawBalloon(ctx, world, b);
  for (const p of world.particles) drawParticle(ctx, p);
  ctx.globalAlpha = 1;
}

/** 小動物 SVG 這一格要擺在哪裡（transform 字串） */
export function critterTransform(world: World, id: number): string | null {
  const c = world.critters.find((it) => it.id === id);
  if (!c) return null;
  const lift = hopOffset(c);
  const tilt = critterTilt(world, c);
  const bob = c.state === "sit" ? Math.sin(c.t * 0.08) * 2 : 0;
  return `translate(${(c.x - c.size / 2).toFixed(1)}px, ${(c.y - c.size / 2 - lift + bob).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg)`;
}
