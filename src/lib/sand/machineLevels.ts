/** 沙子機關的關卡。座標是盤面的格子（120 × 150）；solution 是一種過關的畫法，測試會真的倒沙跑一次。 */
import type { MachineParts, Plank } from "./machine.ts";

export interface MachineLevel extends MachineParts {
  id: string;
  title: string;
  /** 一句話提示，會唸出來 */
  hint: string;
  /** 三顆星要用幾條以內的木板；最多可以同時放 par + 3 條 */
  par: number;
  solution: Plank[];
}

const p = (x1: number, y1: number, x2: number, y2: number): Plank => ({ x1, y1, x2, y2 });

export const MACHINE_LEVELS: MachineLevel[] = [
  {
    id: "first",
    title: "溜滑梯",
    hint: "畫一條斜斜的木板，把沙送進桶子",
    par: 1,
    hoppers: [{ x: 34 }],
    buckets: [{ x: 84, y: 140, w: 34, h: 24 }],
    solution: [p(24, 60, 72, 96)],
  },
  {
    id: "zigzag",
    title: "轉個彎",
    hint: "沙要轉個彎，才到得了桶子",
    par: 2,
    hoppers: [{ x: 60 }],
    buckets: [{ x: 60, y: 140, w: 30, h: 24 }],
    fixed: [p(44, 78, 76, 78)],
    solution: [p(48, 40, 98, 62), p(108, 88, 70, 112)],
  },
  {
    id: "far",
    title: "好遠的桶子",
    hint: "桶子在好遠的地方，木板可以接起來",
    par: 2,
    hoppers: [{ x: 16 }],
    buckets: [{ x: 102, y: 140, w: 28, h: 26 }],
    fixed: [p(60, 96, 60, 148)],
    solution: [p(8, 34, 58, 62), p(56, 72, 92, 100)],
  },
  {
    id: "wheel",
    title: "水車轉轉轉",
    hint: "讓沙掉在水車的一邊，水車就會轉",
    par: 1,
    hoppers: [{ x: 26 }],
    buckets: [],
    wheels: [{ x: 74, y: 100, r: 20 }],
    solution: [p(16, 42, 74, 68)],
  },
  {
    id: "gate",
    title: "開門",
    hint: "先讓水車轉起來，門就會打開",
    par: 1,
    hoppers: [{ x: 92 }],
    buckets: [{ x: 62, y: 144, w: 36, h: 24 }],
    wheels: [{ x: 48, y: 72, r: 16 }],
    gates: [{ x1: 36, y1: 102, x2: 88, y2: 111, wheel: 0 }],
    solution: [p(104, 28, 50, 48)],
  },
  {
    id: "two",
    title: "兩個桶子",
    hint: "沙要分給兩個桶子，一個滿了再換一個",
    par: 2,
    hoppers: [{ x: 60 }],
    buckets: [
      { x: 24, y: 140, w: 30, h: 22 },
      { x: 96, y: 140, w: 30, h: 22 },
    ],
    solution: [p(61, 58, 26, 96), p(59, 58, 94, 96)],
  },
  {
    id: "pink",
    title: "變成粉紅色",
    hint: "沙穿過圈圈會變色，粉紅桶子只收粉紅沙",
    par: 2,
    hoppers: [{ x: 28 }],
    buckets: [{ x: 32, y: 140, w: 34, h: 24, dye: 1 }],
    dyers: [{ x: 92, y: 76, w: 26, dye: 1 }],
    solution: [p(18, 34, 84, 58), p(106, 92, 42, 112)],
  },
  {
    id: "cross",
    title: "各走各的",
    hint: "兩種顏色的沙，要送到一樣顏色的桶子",
    par: 2,
    hoppers: [{ x: 46, dye: 2 }, { x: 74, dye: 3 }],
    buckets: [
      { x: 20, y: 140, w: 30, h: 22, dye: 2 },
      { x: 100, y: 140, w: 30, h: 22, dye: 3 },
    ],
    fixed: [p(60, 30, 60, 100)],
    solution: [p(56, 56, 22, 84), p(64, 56, 98, 84)],
  },
  {
    id: "maze",
    title: "樹枝迷宮",
    hint: "繞過擋路的木頭，把沙送到桶子",
    par: 1,
    hoppers: [{ x: 60 }],
    buckets: [{ x: 60, y: 142, w: 28, h: 24 }],
    fixed: [p(28, 50, 60, 40), p(60, 40, 92, 50), p(46, 84, 14, 96), p(74, 84, 106, 96)],
    solution: [p(18, 60, 56, 76)],
  },
  {
    id: "wheels",
    title: "兩個水車",
    hint: "沙從第一個水車掉下來，再去推第二個",
    par: 2,
    hoppers: [{ x: 24 }],
    buckets: [],
    wheels: [{ x: 46, y: 62, r: 15 }, { x: 84, y: 116, r: 15 }],
    solution: [p(14, 28, 50, 40), p(48, 84, 86, 95)],
  },
  {
    id: "paintgate",
    title: "染色工廠",
    hint: "水車開門，圈圈染色，最後裝進桶子",
    par: 2,
    hoppers: [{ x: 90 }],
    buckets: [{ x: 90, y: 142, w: 34, h: 24, dye: 3 }],
    wheels: [{ x: 40, y: 58, r: 15 }],
    gates: [{ x1: 32, y1: 84, x2: 80, y2: 92, wheel: 0 }],
    dyers: [{ x: 56, y: 101, w: 34, dye: 3 }],
    solution: [p(102, 24, 42, 38), p(36, 110, 78, 115)],
  },
  {
    id: "finale",
    title: "超級機關",
    hint: "水車、圈圈、兩個桶子，全部一起來",
    par: 3,
    hoppers: [{ x: 26 }, { x: 108, dye: 2 }],
    buckets: [
      { x: 84, y: 144, w: 28, h: 22, dye: 2 },
      { x: 26, y: 144, w: 32, h: 22, dye: 1 },
    ],
    wheels: [{ x: 58, y: 60, r: 15 }],
    gates: [{ x1: 50, y1: 84, x2: 96, y2: 92, wheel: 0 }],
    dyers: [{ x: 72, y: 100, w: 32, dye: 1 }],
    solution: [p(16, 26, 60, 40), p(92, 110, 36, 118), p(116, 104, 97, 116)],
  },
];
