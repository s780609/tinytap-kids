/**
 * 夜市的小獎品與特別貼紙：以中心為原點、邊長 100 的向量圖。
 * 檯面的格子、跳出來的獎品、貼紙簿都用同一張。
 */

type Ctx = CanvasRenderingContext2D;

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function line(ctx: Ctx, pts: number[], color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i === 0) ctx.moveTo(pts[0], pts[1]);
    else ctx.lineTo(pts[i], pts[i + 1]);
  }
  ctx.stroke();
}

function shape(ctx: Ctx, d: string, fill: string) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(d));
}

function balloon(ctx: Ctx) {
  ctx.strokeStyle = "#8A7B9E";
  ctx.lineWidth = 3;
  ctx.stroke(new Path2D("M0 22c8 8-8 14 0 24"));
  shape(ctx, "M-6 25l6-8 6 8z", "#C23540");
  ellipse(ctx, 0, -14, 28, 33, "#F2545B");
  shape(ctx, "M27-22a28 33 0 0 1-44 34A33 36 0 0 0 27-22z", "#D9404B");
  ellipse(ctx, -11, -27, 6, 10, "rgba(255,255,255,0.75)", 0.5);
}

function lollipop(ctx: Ctx) {
  line(ctx, [0, 10, 0, 46], "#D8B48C", 7);
  line(ctx, [2, 24, 2, 46], "#F1D9B9", 2);
  circle(ctx, 0, -14, 31, "#F0629B");
  // 漩渦
  ctx.strokeStyle = "#FFF3C4";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = i * 0.2;
    const r = 2 + i * 0.42;
    const x = Math.cos(a) * r;
    const y = -14 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = "#C23F76";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -14, 31, 0, Math.PI * 2);
  ctx.stroke();
  ellipse(ctx, -14, -30, 8, 4, "rgba(255,255,255,0.7)", -0.7);
}

function tanghulu(ctx: Ctx) {
  line(ctx, [-26, 42, 24, -40], "#D9A867", 5);
  for (const [x, y] of [
    [-10, 16],
    [2, -4],
    [14, -24],
  ]) {
    circle(ctx, x, y, 15, "#B32230");
    circle(ctx, x - 1, y - 1.5, 13.5, "#E63946");
    ellipse(ctx, x - 5, y - 6, 4.5, 3, "rgba(255,255,255,0.85)", -0.7);
  }
  // 糖衣拉出來的小尖角
  shape(ctx, "M22-38l10-6-4 11z", "#FFC9C2");
}

function bear(ctx: Ctx) {
  for (const s of [-1, 1]) {
    circle(ctx, s * 24, -26, 13, "#A0714F");
    circle(ctx, s * 24, -26, 6.5, "#E8BE98");
  }
  ellipse(ctx, 0, 2, 36, 33, "#B98560");
  ellipse(ctx, 0, 14, 17, 13, "#F6DFC6");
  ellipse(ctx, 0, 8, 6, 4.5, "#4A2F20");
  line(ctx, [0, 11, 0, 16], "#4A2F20", 2.5);
  ctx.beginPath();
  ctx.arc(0, 13, 7, 0.4, Math.PI - 0.4);
  ctx.stroke();
  for (const s of [-1, 1]) {
    circle(ctx, s * 14, -4, 4.6, "#33211A");
    circle(ctx, s * 14 - 1.5, -5.6, 1.6, "#FFFFFF");
    ellipse(ctx, s * 25, 7, 5, 3.6, "#F2938C");
  }
  // 領結
  shape(ctx, "M0 38l-15-8v15zM0 38l15-8v15z", "#3D8BFD");
  circle(ctx, 0, 37.5, 4.5, "#2163C9");
}

function shavedIce(ctx: Ctx) {
  shape(ctx, "M-30 8C-32-18-12-38 0-40 14-37 32-18 30 8z", "#E9F6FF");
  shape(ctx, "M-27-6c2-18 14-30 27-34 14 4 26 18 27 34-8 7-12-4-18 1-7 7-11-2-17 1-8 6-12-7-19-2z", "#F0629B");
  circle(ctx, 0, -38, 6.5, "#E63946");
  for (const [x, y] of [
    [-15, 1],
    [4, 4],
    [19, -1],
  ])
    shape(ctx, `M${x - 6} ${y - 5}h12v11h-12z`, "#FFB733");
  ellipse(ctx, -11, -24, 3.5, 8, "rgba(255,255,255,0.6)", 0.6);
  shape(ctx, "M-36 8h72c-2 20-14 28-24 30h-24c-10-2-22-10-24-30z", "#3D8BFD");
  shape(ctx, "M-36 8h72l-1 7h-70z", "#7FB4FF");
  shape(ctx, "M-15 38h30v6h-30z", "#2163C9");
}

function corn(ctx: Ctx) {
  ctx.save();
  ctx.rotate(0.5);
  line(ctx, [0, 30, 0, 48], "#D9A867", 6);
  ellipse(ctx, 0, -8, 18, 37, "#E8A21C");
  for (let row = 0; row < 9; row++) {
    const y = -36 + row * 7;
    const half = 17 * Math.sqrt(Math.max(0, 1 - ((y + 8) / 38) ** 2));
    for (let k = -1; k <= 1; k++) {
      // 烤過的地方深一點
      const burnt = (row * 3 + k * 2 + 9) % 7 === 0;
      ellipse(ctx, k * half * 0.62, y, half * 0.3, 3.1, burnt ? "#A8620F" : "#FFD84D");
    }
  }
  shape(ctx, "M-4 34C-26 30-28 6-20-6-14 10-6 18 0 30z", "#38B36A");
  shape(ctx, "M4 34C26 30 28 6 20-6 14 10 6 18 0 30z", "#228049");
  ctx.restore();
}

function windChime(ctx: Ctx) {
  line(ctx, [0, -46, 0, -34], "#8A7B9E", 3);
  shape(ctx, "M-26-6a26 28 0 0 1 52 0c-6 6-46 6-52 0z", "#A8E1F2");
  shape(ctx, "M-26-6c6 6 46 6 52 0l-2 6c-8 5-40 5-48 0z", "#5DB7D6");
  circle(ctx, -9, -16, 5, "#F2545B");
  circle(ctx, 9, -20, 4, "#FFCA3A");
  shape(ctx, "M-9-16q-10 0-12-5 8-2 12 5z", "#F2545B");
  ellipse(ctx, -14, -26, 3, 6, "rgba(255,255,255,0.85)", 0.8);
  line(ctx, [0, -2, 0, 14], "#8A7B9E", 2.5);
  circle(ctx, 0, 4, 4, "#FFCA3A");
  shape(ctx, "M-9 14h18v30l-9-6-9 6z", "#F0629B");
  line(ctx, [-3, 21, 3, 21], "#FFFFFF", 2.5);
  line(ctx, [-3, 27, 3, 27], "#FFFFFF", 2.5);
}

function fireworks(ctx: Ctx) {
  const burst = (x: number, y: number, r: number, n: number, colors: string[]) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const c = colors[i % colors.length];
      line(ctx, [x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75], c, 5);
      circle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, 3.6, c);
    }
    circle(ctx, x, y, r * 0.14, "#FFFFFF");
  };
  burst(-6, -6, 36, 12, ["#F2545B", "#FFCA3A", "#3D8BFD"]);
  burst(29, 28, 15, 8, ["#38B36A", "#FFCA3A"]);
  circle(ctx, -30, 34, 4, "#F0629B");
}

function rainbow(ctx: Ctx) {
  ["#F2545B", "#FF8A3D", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8"].forEach((c, i) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 6.4;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.arc(0, 18, 42 - i * 6, Math.PI, 0);
    ctx.stroke();
  });
  for (const s of [-1, 1]) {
    circle(ctx, s * 38, 22, 9, "#FFFFFF");
    circle(ctx, s * 26, 18, 11, "#FFFFFF");
    circle(ctx, s * 16, 23, 8, "#F1F5FF");
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(s * 27 - 19, 19, 38, 13, 6.5);
    ctx.fill();
  }
}

function lantern(ctx: Ctx) {
  line(ctx, [0, -46, 0, -34], "#C98A1B", 3);
  shape(ctx, "M-12-36h24v8h-24z", "#FFCA3A");
  ellipse(ctx, 0, -4, 36, 27, "#E63946");
  for (const rx of [24, 10]) {
    ctx.strokeStyle = "#B32230";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -4, rx, 27, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ellipse(ctx, 0, -4, 13, 14, "rgba(255,226,130,0.9)");
  ellipse(ctx, -23, -13, 4, 8, "rgba(255,255,255,0.45)", 0.4);
  shape(ctx, "M-12 20h24v7h-24z", "#FFCA3A");
  for (const x of [-6, 0, 6]) line(ctx, [x, 28, x, 45], "#FF8A3D", 3.5);
}

const ART: Record<string, (ctx: Ctx) => void> = {
  balloon,
  lollipop,
  tanghulu,
  bear,
  "shaved-ice": shavedIce,
  corn,
  pinwheel: windChime,
  fireworks,
  rainbow,
  lantern,
};

/** 每張貼紙固定一支函式（給 ArtCanvas 用） */
export function stickerDrawer(id: string): (ctx: Ctx) => void {
  return ART[id] ?? balloon;
}

/** 在目前的座標系畫一張貼紙：中心 (x, y)、邊長 size */
export function drawSticker(ctx: Ctx, id: string, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  stickerDrawer(id)(ctx);
  ctx.restore();
}
