/**
 * 畫畫板的著色圖：自己畫的線稿，座標在 0～400 × 0～400 的範圍內。
 * 跟描繪模板共用同一個介面，只用 stroke 畫線；每一塊盡量圍成封閉的區域，填色桶才不會漏出去。
 */

import type { TraceTemplate } from "./traceTemplates.ts";

type Ctx = CanvasRenderingContext2D;

const circle = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
};

const star = (ctx: Ctx, cx: number, cy: number, r: number) => {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rad = k % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
};

const cloud = (ctx: Ctx, x: number, y: number) => {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 15, y, x - 12, y - 15);
  ctx.quadraticCurveTo(x - 8, y - 30, x + 10, y - 25);
  ctx.quadraticCurveTo(x + 20, y - 43, x + 40, y - 33);
  ctx.quadraticCurveTo(x + 65, y - 37, x + 65, y - 17);
  ctx.quadraticCurveTo(x + 78, y - 13, x + 72, y);
  ctx.closePath();
  ctx.stroke();
};

function drawButterfly(ctx: Ctx, ox: number, oy: number, s: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  // 左右對稱：m = 1 是左邊、-1 是右邊
  for (const m of [1, -1]) {
    const x = (dx: number) => 200 - m * dx;
    // 上翅
    ctx.beginPath();
    ctx.moveTo(x(12), 170);
    ctx.bezierCurveTo(x(50), 55, x(175), 55, x(162), 170);
    ctx.bezierCurveTo(x(155), 218, x(60), 228, x(12), 208);
    ctx.closePath();
    ctx.stroke();
    // 下翅
    ctx.beginPath();
    ctx.moveTo(x(12), 214);
    ctx.bezierCurveTo(x(80), 222, x(145), 262, x(112), 322);
    ctx.bezierCurveTo(x(82), 362, x(22), 312, x(10), 258);
    ctx.closePath();
    ctx.stroke();
    // 翅膀上的圓點
    circle(ctx, x(92), 138, 24);
    circle(ctx, x(134), 178, 11);
    circle(ctx, x(74), 282, 17);
    // 觸角
    ctx.beginPath();
    ctx.moveTo(x(9), 104);
    ctx.quadraticCurveTo(x(30), 62, x(50), 56);
    ctx.stroke();
    circle(ctx, x(55), 53, 6);
  }

  // 身體與頭
  ctx.beginPath();
  ctx.ellipse(200, 215, 13, 72, 0, 0, Math.PI * 2);
  ctx.stroke();
  circle(ctx, 200, 122, 21);
  circle(ctx, 192, 118, 3);
  circle(ctx, 208, 118, 3);
  ctx.beginPath();
  ctx.arc(200, 124, 9, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

function drawFish(ctx: Ctx, ox: number, oy: number, s: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  // 身體
  ctx.beginPath();
  ctx.ellipse(180, 200, 125, 85, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 尾巴（兩端接在身體的輪廓上）
  ctx.beginPath();
  ctx.moveTo(303, 185);
  ctx.quadraticCurveTo(350, 140, 382, 128);
  ctx.quadraticCurveTo(360, 200, 382, 272);
  ctx.quadraticCurveTo(350, 260, 303, 215);
  ctx.stroke();

  // 背鰭與腹鰭
  ctx.beginPath();
  ctx.moveTo(150, 118);
  ctx.quadraticCurveTo(190, 55, 240, 126);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(170, 284);
  ctx.quadraticCurveTo(192, 335, 225, 279);
  ctx.stroke();

  // 鰓蓋和兩條花紋，把身體分成四塊
  ctx.beginPath();
  ctx.moveTo(150, 118);
  ctx.quadraticCurveTo(172, 200, 150, 282);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(205, 117);
  ctx.quadraticCurveTo(228, 200, 205, 283);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(255, 132);
  ctx.quadraticCurveTo(275, 200, 255, 268);
  ctx.stroke();

  // 眼睛和嘴巴
  circle(ctx, 108, 172, 17);
  circle(ctx, 104, 172, 6);
  ctx.beginPath();
  ctx.moveTo(62, 216);
  ctx.quadraticCurveTo(78, 232, 98, 222);
  ctx.stroke();

  // 泡泡
  circle(ctx, 48, 118, 13);
  circle(ctx, 76, 76, 9);
  circle(ctx, 40, 62, 6);

  ctx.restore();
}

function drawFlower(ctx: Ctx, ox: number, oy: number, s: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  // 六片花瓣圍著花心，彼此剛好不重疊
  for (let k = 0; k < 6; k++) {
    const a = ((k * 60 + 30) * Math.PI) / 180;
    circle(ctx, 200 + Math.cos(a) * 66, 150 + Math.sin(a) * 66, 32);
  }
  circle(ctx, 200, 150, 34);
  circle(ctx, 188, 143, 4);
  circle(ctx, 212, 143, 4);
  ctx.beginPath();
  ctx.arc(200, 150, 15, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // 莖
  ctx.beginPath();
  ctx.moveTo(194, 248);
  ctx.quadraticCurveTo(186, 310, 194, 376);
  ctx.lineTo(206, 376);
  ctx.quadraticCurveTo(198, 310, 206, 248);
  ctx.closePath();
  ctx.stroke();

  // 葉子
  ctx.beginPath();
  ctx.moveTo(191, 325);
  ctx.quadraticCurveTo(130, 268, 104, 300);
  ctx.quadraticCurveTo(136, 350, 191, 325);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(203, 300);
  ctx.quadraticCurveTo(262, 246, 290, 276);
  ctx.quadraticCurveTo(262, 328, 203, 300);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
}

function drawRocket(ctx: Ctx, ox: number, oy: number, s: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  // 火箭身體
  ctx.beginPath();
  ctx.moveTo(200, 40);
  ctx.bezierCurveTo(255, 90, 262, 190, 250, 290);
  ctx.lineTo(150, 290);
  ctx.bezierCurveTo(138, 190, 145, 90, 200, 40);
  ctx.closePath();
  ctx.stroke();

  // 鼻錐和底部的色帶
  ctx.beginPath();
  ctx.moveTo(157, 112);
  ctx.quadraticCurveTo(200, 126, 243, 112);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(147, 255);
  ctx.lineTo(253, 255);
  ctx.stroke();

  // 圓窗
  circle(ctx, 200, 172, 30);
  circle(ctx, 200, 172, 20);

  // 兩片尾翼
  for (const m of [1, -1]) {
    const x = (dx: number) => 200 - m * dx;
    ctx.beginPath();
    ctx.moveTo(x(55), 220);
    ctx.quadraticCurveTo(x(105), 250, x(108), 326);
    ctx.lineTo(x(50), 290);
    ctx.stroke();
  }

  // 火焰（外焰和內焰）
  ctx.beginPath();
  ctx.moveTo(168, 290);
  ctx.quadraticCurveTo(162, 342, 200, 378);
  ctx.quadraticCurveTo(238, 342, 232, 290);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(185, 290);
  ctx.quadraticCurveTo(182, 322, 200, 346);
  ctx.quadraticCurveTo(218, 322, 215, 290);
  ctx.stroke();

  // 星星和小星球
  star(ctx, 72, 92, 20);
  star(ctx, 332, 118, 16);
  star(ctx, 338, 236, 13);
  circle(ctx, 66, 222, 22);
  ctx.beginPath();
  ctx.moveTo(46, 214);
  ctx.quadraticCurveTo(66, 226, 87, 216);
  ctx.stroke();

  ctx.restore();
}

function drawHouse(ctx: Ctx, ox: number, oy: number, s: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  // 牆
  ctx.beginPath();
  ctx.rect(110, 190, 180, 150);
  ctx.stroke();

  // 屋頂
  ctx.beginPath();
  ctx.moveTo(90, 190);
  ctx.lineTo(200, 95);
  ctx.lineTo(310, 190);
  ctx.closePath();
  ctx.stroke();

  // 煙囪（接在屋頂斜邊上）和煙
  ctx.beginPath();
  ctx.moveTo(245, 134);
  ctx.lineTo(245, 105);
  ctx.lineTo(272, 105);
  ctx.lineTo(272, 157);
  ctx.stroke();
  circle(ctx, 262, 86, 8);
  circle(ctx, 274, 66, 10);

  // 閣樓的圓窗
  circle(ctx, 200, 152, 15);

  // 門
  ctx.beginPath();
  ctx.moveTo(178, 340);
  ctx.lineTo(178, 284);
  ctx.arc(200, 284, 22, Math.PI, 0);
  ctx.lineTo(222, 340);
  ctx.stroke();
  circle(ctx, 213, 312, 3);

  // 兩扇窗
  for (const wx of [126, 232]) {
    ctx.beginPath();
    ctx.rect(wx, 214, 42, 42);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + 21, 214);
    ctx.lineTo(wx + 21, 256);
    ctx.moveTo(wx, 235);
    ctx.lineTo(wx + 42, 235);
    ctx.stroke();
  }

  // 地面
  ctx.beginPath();
  ctx.moveTo(24, 340);
  ctx.lineTo(376, 340);
  ctx.stroke();

  // 樹
  circle(ctx, 345, 285, 30);
  ctx.beginPath();
  ctx.moveTo(339, 314);
  ctx.lineTo(339, 340);
  ctx.moveTo(351, 314);
  ctx.lineTo(351, 340);
  ctx.stroke();

  // 太陽
  circle(ctx, 62, 78, 26);
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    ctx.moveTo(62 + Math.cos(a) * 34, 78 + Math.sin(a) * 34);
    ctx.lineTo(62 + Math.cos(a) * 46, 78 + Math.sin(a) * 46);
  }
  ctx.stroke();

  ctx.restore();
}

function drawCar(ctx: Ctx, ox: number, oy: number, s: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  // 車身（底部留兩個輪拱）
  ctx.beginPath();
  ctx.moveTo(50, 250);
  ctx.lineTo(50, 215);
  ctx.quadraticCurveTo(50, 195, 75, 192);
  ctx.lineTo(120, 188);
  ctx.quadraticCurveTo(140, 135, 180, 130);
  ctx.lineTo(255, 130);
  ctx.quadraticCurveTo(290, 135, 305, 190);
  ctx.lineTo(335, 196);
  ctx.quadraticCurveTo(355, 200, 355, 225);
  ctx.lineTo(355, 250);
  ctx.lineTo(318, 250);
  ctx.arc(285, 250, 33, 0, Math.PI, true);
  ctx.lineTo(148, 250);
  ctx.arc(115, 250, 33, 0, Math.PI, true);
  ctx.closePath();
  ctx.stroke();

  // 輪子
  for (const wx of [115, 285]) {
    circle(ctx, wx, 252, 26);
    circle(ctx, wx, 252, 10);
  }

  // 前後車窗
  ctx.beginPath();
  ctx.moveTo(215, 145);
  ctx.lineTo(250, 145);
  ctx.quadraticCurveTo(276, 150, 286, 188);
  ctx.lineTo(215, 188);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(200, 145);
  ctx.lineTo(183, 145);
  ctx.quadraticCurveTo(155, 150, 140, 188);
  ctx.lineTo(200, 188);
  ctx.closePath();
  ctx.stroke();

  // 車門線、門把、車燈
  ctx.beginPath();
  ctx.moveTo(207, 188);
  ctx.lineTo(207, 250);
  ctx.moveTo(222, 206);
  ctx.lineTo(242, 206);
  ctx.stroke();
  circle(ctx, 338, 216, 9);
  ctx.beginPath();
  ctx.rect(50, 208, 11, 18);
  ctx.stroke();

  // 馬路
  ctx.beginPath();
  ctx.moveTo(20, 280);
  ctx.lineTo(380, 280);
  for (let x = 40; x < 370; x += 70) {
    ctx.moveTo(x, 308);
    ctx.lineTo(x + 36, 308);
  }
  ctx.stroke();

  // 雲和太陽
  cloud(ctx, 70, 96);
  circle(ctx, 320, 70, 24);

  ctx.restore();
}

export const COLORING_TEMPLATES: TraceTemplate[] = [
  { name: "butterfly", label: "蝴蝶", emoji: "🦋", kind: "color", draw: drawButterfly },
  { name: "fish", label: "小魚", emoji: "🐟", kind: "color", draw: drawFish },
  { name: "flower", label: "花朵", emoji: "🌼", kind: "color", draw: drawFlower },
  { name: "rocket", label: "火箭", emoji: "🚀", kind: "color", draw: drawRocket },
  { name: "house", label: "房子", emoji: "🏠", kind: "color", draw: drawHouse },
  { name: "car", label: "汽車", emoji: "🚗", kind: "color", draw: drawCar },
];
