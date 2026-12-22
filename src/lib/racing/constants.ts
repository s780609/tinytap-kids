/**
 * 賽車的共用常數與型別。
 * 座標：x 是路面上的橫向位置（0 = 左邊線、1 = 右邊線），y 是「在車子前方多遠」（邏輯單位，
 * 路寬 ROAD_W 個單位；負的代表已經在車子後面）。畫面怎麼縮放由元件決定，模擬不管螢幕大小。
 */

/** 模擬固定 60 tick/秒 */
export const TPS = 60;
/** 路寬（邏輯單位） */
export const ROAD_W = 300;
export const LANES = 3;
/** 三條車道的中心 x */
export const LANE_X: readonly number[] = [1 / 6, 1 / 2, 5 / 6];
export const CAR_SIZE = 50;
export const ITEM_SIZE = 40;
/** 東西在車子前方這麼遠的地方出現（比任何螢幕看得到的距離都遠） */
export const SPAWN_AHEAD = 900;
/** 掉到車子後面這麼遠就移除 */
export const BEHIND_LIMIT = 260;
/** 撞到 3 次就要休息 */
export const MAX_HITS = 3;

/** 倒數 3、2、1 各一秒 */
export const COUNTDOWN_TICKS = 180;
/** 過終點線（或要休息）之後，再演這麼久才出結算 */
export const ENDING_TICKS = 110;

/** 車子追上目標位置的速度（每 tick 補上差距的比例） */
export const STEER_LERP = 0.15;
/** 手指直接按在路上時追得更緊，車子像黏在手指上 */
export const DRAG_LERP = 0.3;
/**
 * 左右鍵（螢幕上的按鈕或鍵盤）：按一下就換到隔壁車道的正中間；
 * 按住不放，每隔這麼久再換一條（小小孩常常按住不放，也不會停在兩條車道中間）。
 */
export const HOLD_REPEAT_TICKS = 22;
/** 目標位置離車道中心這麼近就算「已經在這條車道上」 */
export const LANE_EPS = 0.04;
/** 目標位置的範圍 */
export const TARGET_MIN = 0.1;
export const TARGET_MAX = 0.9;
/** 車身不超出邊線 */
export const CAR_MARGIN = (CAR_SIZE / 2 + 4) / ROAD_W;

/** 撞到之後閃爍無敵多久 */
export const HIT_GRACE_TICKS = 90;
/** 撞到之後慢下來、再慢慢恢復的時間 */
export const BUMP_TICKS = 45;
/** 打滑持續多久 */
export const SLIP_TICKS = 40;
/** 磁鐵持續多久、吸多遠 */
export const MAGNET_TICKS = 420;
export const MAGNET_RANGE = 190;
export const MAGNET_PULL = 9;
/** 加速持續多久、快多少；結束後再給一點點無敵緩衝 */
export const BOOST_TICKS = 210;
export const BOOST_FACTOR = 1.5;
export const BOOST_GRACE_TICKS = 45;
/** 別的車自己往前開的速度（占捲動速度的比例），所以靠近得比較慢 */
export const TRAFFIC_PACE = 0.35;

export type SolidKind = "rock" | "castle" | "log" | "snowman" | "cone" | "traffic";
export type SlickKind = "puddle" | "mud" | "ice";
export type PowerKind = "magnet" | "shield" | "boost" | "heart";
export type ItemKind = "coin" | SolidKind | SlickKind | PowerKind;
export type ItemClass = "coin" | "solid" | "slick" | "power";

export const ITEM_CLASS: Readonly<Record<ItemKind, ItemClass>> = {
  coin: "coin",
  rock: "solid",
  castle: "solid",
  log: "solid",
  snowman: "solid",
  cone: "solid",
  traffic: "solid",
  puddle: "slick",
  mud: "slick",
  ice: "slick",
  magnet: "power",
  shield: "power",
  boost: "power",
  heart: "power",
};

export interface Item {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  /** 外觀變化（石頭形狀、別的車的顏色…），0～3 */
  variant: number;
}

export type TrackId = "meadow" | "beach" | "forest" | "snow" | "night";

export interface TrackDef {
  id: TrackId;
  name: string;
  icon: string;
  /** 全長（邏輯單位） */
  length: number;
  /** 起跑與終點前的速度（單位／tick），中間線性變快 */
  speedStart: number;
  speedEnd: number;
  /** 每隔幾 tick 出一排東西 */
  rowTicks: number;
  /** 一排是障礙物的機率 */
  obstacleRate: number;
  /** 障礙那一排一次出兩個的機率 */
  doubleRate: number;
  /** 一排是會打滑的東西的機率 */
  slickRate: number;
  /** 一排是別的車的機率 */
  trafficRate: number;
  solids: readonly SolidKind[];
  slick: SlickKind | null;
  /**
   * 可不可以出「夾擊」：上一排擋住的車道，這一排馬上變成唯一的安全車道。
   * 前面幾條賽道不出，讓小朋友有一整排的時間換車道。
   */
  squeeze: boolean;
  /** 安全車道換位置的機率（越高越需要左右閃） */
  weave: number;
  /** 這條賽道會出現的道具（愛心另外算：撞過才會出現） */
  powers: readonly PowerKind[];
  /** 拿到兩顆、三顆星需要的金幣數 */
  starCoins: readonly [number, number];
}

export type Phase = "countdown" | "racing" | "ending" | "done";
export type Outcome = "finish" | "rest";

export interface RaceInput {
  /** 按住的方向：-1 左、1 右、0 沒按 */
  steer: -1 | 0 | 1;
  /** 手指直接指定的位置（0～1），沒有就是 null */
  targetX: number | null;
}

export type RaceEvent =
  | { type: "count"; n: number }
  | { type: "go" }
  | { type: "coin"; x: number; y: number }
  | { type: "hit"; kind: SolidKind; x: number; y: number }
  | { type: "shieldPop"; x: number; y: number }
  | { type: "smash"; x: number; y: number }
  | { type: "slip"; kind: SlickKind }
  | { type: "power"; kind: PowerKind }
  | { type: "powerEnd"; kind: "magnet" | "boost" }
  | { type: "finish" }
  | { type: "rest" }
  | { type: "done" };

/** 出題用的狀態：安全車道一排最多移一格，障礙不會放在安全車道上 */
export interface GenState {
  safeLane: number;
  /** 已經出了幾排 */
  rows: number;
  /** 距離上一個道具幾排、下一個道具要等幾排 */
  sincePower: number;
  nextPower: number;
  /** 上一排哪幾條車道有東西擋著（位元：第 n 條車道 = 1 << n） */
  prevBlocked: number;
}

export interface RaceState {
  seed: number;
  track: TrackDef;
  phase: Phase;
  outcome: Outcome | null;
  /** 這個階段已經過了幾 tick */
  phaseTicks: number;
  /** 開賽後的 tick 數（倒數不算） */
  ticks: number;
  /** 已經開了多遠 */
  dist: number;
  /** 目前的捲動速度（單位／tick） */
  speed: number;
  carX: number;
  targetX: number;
  /** 正按著的左右鍵方向與按了多久（換車道用） */
  holdDir: -1 | 0 | 1;
  holdTicks: number;
  coins: number;
  hits: number;
  /** 被道具或加速撞飛的障礙物數量 */
  smashed: number;
  graceTicks: number;
  bumpTicks: number;
  slipTicks: number;
  slipDir: -1 | 1;
  magnetTicks: number;
  boostTicks: number;
  shield: boolean;
  items: Item[];
  nextId: number;
  /** 還要幾 tick 出下一排 */
  rowTimer: number;
  gen: GenState;
}
