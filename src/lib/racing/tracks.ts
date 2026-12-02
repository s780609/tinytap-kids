/**
 * 五條賽道：一條比一條長一點、快一點、障礙多一點。
 * 第一條「草原」比原本單一關卡的賽車更慢、石頭更少，後面的才慢慢變難。
 */
import type { Outcome, TrackDef, TrackId } from "./constants.ts";

export const TRACKS: readonly TrackDef[] = [
  {
    id: "meadow",
    name: "草原",
    icon: "🌼",
    length: 16000,
    speedStart: 3,
    speedEnd: 4.4,
    rowTicks: 60,
    obstacleRate: 0.2,
    doubleRate: 0,
    slickRate: 0,
    trafficRate: 0,
    solids: ["rock"],
    slick: null,
    squeeze: false,
    weave: 0.3,
    powers: ["magnet", "shield"],
    starCoins: [15, 30],
  },
  {
    id: "beach",
    name: "海邊",
    icon: "🏖️",
    length: 19000,
    speedStart: 3.2,
    speedEnd: 4.8,
    rowTicks: 56,
    obstacleRate: 0.3,
    doubleRate: 0.1,
    slickRate: 0.12,
    trafficRate: 0,
    solids: ["castle", "rock"],
    slick: "puddle",
    squeeze: false,
    weave: 0.34,
    powers: ["magnet", "shield", "boost"],
    starCoins: [18, 34],
  },
  {
    id: "forest",
    name: "森林",
    icon: "🌲",
    length: 22000,
    speedStart: 3.4,
    speedEnd: 5.2,
    rowTicks: 54,
    obstacleRate: 0.34,
    doubleRate: 0.2,
    slickRate: 0.12,
    trafficRate: 0,
    solids: ["log", "rock"],
    slick: "mud",
    squeeze: false,
    weave: 0.38,
    powers: ["magnet", "shield", "boost"],
    starCoins: [20, 38],
  },
  {
    id: "snow",
    name: "雪地",
    icon: "⛄",
    length: 25000,
    speedStart: 3.6,
    speedEnd: 5.6,
    rowTicks: 52,
    obstacleRate: 0.36,
    doubleRate: 0.25,
    slickRate: 0.18,
    trafficRate: 0,
    solids: ["snowman", "rock"],
    slick: "ice",
    squeeze: true,
    weave: 0.42,
    powers: ["magnet", "shield", "boost"],
    starCoins: [22, 42],
  },
  {
    id: "night",
    name: "夜晚",
    icon: "🌙",
    length: 28000,
    speedStart: 3.8,
    speedEnd: 6,
    rowTicks: 50,
    obstacleRate: 0.3,
    doubleRate: 0.25,
    slickRate: 0.08,
    trafficRate: 0.16,
    solids: ["cone"],
    slick: "puddle",
    squeeze: true,
    weave: 0.42,
    powers: ["magnet", "shield", "boost"],
    starCoins: [25, 46],
  },
];

export function getTrack(id: TrackId): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export function trackIndex(id: TrackId): number {
  return Math.max(0, TRACKS.findIndex((t) => t.id === id));
}

/** 這一趟拿幾顆星：到終點 1 顆，金幣夠多再加 1、2 顆；中途休息 0 顆 */
export function starsFor(track: TrackDef, coins: number, outcome: Outcome): number {
  if (outcome !== "finish") return 0;
  return 1 + (coins >= track.starCoins[0] ? 1 : 0) + (coins >= track.starCoins[1] ? 1 : 0);
}
