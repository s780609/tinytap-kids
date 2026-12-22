"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import ParticleCanvas from "@/components/baby/ParticleCanvas";
import { midiToFreq, parseMelody } from "@/lib/rhythm/music";
import {
  CUSTOMERS,
  DISHES,
  HAPPY_BIRTHDAY,
  TOPPINGS,
  acceptsDrop,
  addCreation,
  addItem,
  candleAt,
  candleCount,
  clampToRegion,
  makeOrder,
  orderStatus,
  orderText,
  recordServe,
  removeCreation,
  spotIn,
  thanksText,
  toCreation,
  trayOf,
  undoItem,
  type CustomerId,
  type Dish,
  type Order,
  type Placed,
  type ToppingId,
} from "@/lib/kitchen/kitchen";
import { buzz } from "@/lib/utils/haptics";
import { RoundButton, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { BITE_COUNT, DISH_VIEWBOX, DishArt, ToppingIcon } from "@/components/toddler/kitchen/KitchenArt";
import { CheckIcon, CustomerFace, CustomerSeat, HeartIcon } from "@/components/toddler/kitchen/Customers";
import KitchenGallery from "@/components/toddler/kitchen/KitchenGallery";
import KitchenMenu from "@/components/toddler/kitchen/KitchenMenu";
import { galleryStore, statsStore } from "@/components/toddler/kitchen/store";

type Phase = "cook" | "candles" | "done";

interface Drag {
  topping: ToppingId;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  /** 按下去的時候已經是選好的 */
  again: boolean;
  /** 拖曳中圖案的大小，跟放到料理上一樣大 */
  size: number;
}

/** 拖曳時圖案浮在手指上方一點，才看得到要放在哪 */
const LIFT = 36;
/** 移動超過幾 px 才算拖曳，不然當成點一下 */
const DRAG_PX = 10;
/** 手指在料理上滑：每滑過這麼遠（料理座標）就再撒一個 */
const SPRINKLE_GAP = 24;
/** 端上桌之後，每一口隔多久、張嘴到咬下去多久 */
const FIRST_BITE_MS = 1100;
const BITE_MS = 850;
const OPEN_MS = 350;

/** 送完餐，客人的反應 */
interface Verdict {
  perfect: boolean;
  missing: ToppingId[];
}

/** 每次放上去角度、大小都差一點點，看起來才像真的撒上去的 */
function randomPose(topping: ToppingId): Pick<Placed, "rot" | "scale"> {
  const info = TOPPINGS[topping];
  return {
    rot: info.spin ? Math.random() * 360 : (Math.random() - 0.5) * 16,
    scale: info.candle ? 1 : (info.size ?? 1) * (0.9 + Math.random() * 0.25),
  };
}

const randomSpot = (dish: Dish) => spotIn(dish.region, Math.random(), Math.random());
const randomFriend = () => CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)].id;

export default function KitchenGame() {
  const { settings } = useSettings();
  const stats = useSyncExternalStore(statsStore.subscribe, statsStore.get, statsStore.getServer);
  const gallery = useSyncExternalStore(galleryStore.subscribe, galleryStore.get, galleryStore.getServer);
  const [dishIdx, setDishIdx] = useState<number | null>(null);
  const [showGallery, setShowGallery] = useState(false);
  const [items, setItems] = useState<Placed[]>([]);
  const [phase, setPhase] = useState<Phase>("cook");
  const [lit, setLit] = useState<number[]>([]);
  const [blown, setBlown] = useState<number[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** 選好的配料：點料理就放在點的地方（沒選就用左邊第一個） */
  const [selected, setSelected] = useState<ToppingId | null>(null);
  /** 客人點餐：現在這位客人的點菜單（自己做的時候是 null） */
  const [order, setOrder] = useState<Order | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  /** 按「重來」之前的配料：馬上按「上一步」還救得回來 */
  const [cleared, setCleared] = useState<Placed[]>([]);
  /** 來吃的朋友：點餐時是那位客人，自己做的時候隨便來一位 */
  const [eater, setEater] = useState<CustomerId>("bear");
  const [bites, setBites] = useState(0);
  const [mouthOpen, setMouthOpen] = useState(false);
  /** 最新的配料：手指滑得快時，畫面還沒更新就要再放下一個，不能拿舊的來加 */
  const itemsRef = useRef<Placed[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const keyRef = useRef(1);
  const songBusRef = useRef<GainNode | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 正在料理上滑的手指，和上一個撒下去的位置 */
  const strokeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const rngRef = useRef({ seed: 1 });

  const dish = dishIdx === null ? null : DISHES[dishIdx];

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const stopSong = useCallback(() => {
    songBusRef.current?.disconnect();
    songBusRef.current = null;
  }, []);

  const commit = useCallback((next: Placed[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    rngRef.current = { seed: (Date.now() % 2147483646) + 1 };
    // 切到背景：生日快樂歌和正在唸的話停掉
    const onHide = () => {
      if (!document.hidden) return;
      stopSong();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stopSong();
      clearTimers();
    };
  }, [stopSong, clearTimers]);

  const reset = useCallback(() => {
    stopSong();
    clearTimers();
    commit([]);
    setPhase("cook");
    setLit([]);
    setBlown([]);
    setDrag(null);
    setSelected(null);
    setVerdict(null);
    setCleared([]);
    setBites(0);
    setMouthOpen(false);
    strokeRef.current = null;
  }, [stopSong, clearTimers, commit]);

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  };
  const sayLater = (text: string, ms: number) => later(() => audioManager.speak(text), ms);

  const openDish = (i: number) => {
    audioManager.pop();
    reset();
    setOrder(null);
    setDishIdx(i);
  };

  /** 下一位客人：出一張新的點菜單，直接開那道料理 */
  const nextCustomer = () => {
    audioManager.pop();
    reset();
    const o = makeOrder(rngRef.current, statsStore.get().served, order);
    setOrder(o);
    setDishIdx(DISHES.findIndex((d) => d.id === o.dish));
    sayLater(orderText(o), 500);
  };

  const toMenu = () => {
    audioManager.pop();
    reset();
    setOrder(null);
    setDishIdx(null);
  };

  /** 螢幕座標 → 料理的 200×200 座標（viewBox 有裁切、置中，用 CTM 換算最準） */
  const toFood = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const pt = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };

  const place = (topping: ToppingId, spot: { x: number; y: number }) => {
    if (!dish || phase !== "cook") return;
    const info = TOPPINGS[topping];
    const before = itemsRef.current;
    const next = addItem(before, {
      key: keyRef.current++,
      topping,
      x: spot.x,
      y: spot.y,
      ...randomPose(topping),
    });
    if (!next) {
      // 蠟燭插滿了
      audioManager.wrong();
      return;
    }
    commit(next);
    setCleared([]);
    buzz("tap");
    if (info.sound === "bubble") audioManager.bubble();
    else if (info.sound === "sand") audioManager.sand();
    else audioManager.pop();
    // 第一次放上客人點的配料：叮一聲，點菜單上打勾
    if (order?.want.includes(topping) && !before.some((p) => p.topping === topping)) audioManager.ding();
  };

  const current = selected ?? dish?.left[0] ?? null;

  /** 點料理：把選好的配料放在點的地方；蠟燭點著時是把火焰吹熄 */
  const onFoodDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dish || !current) return;
    const p = toFood(e.clientX, e.clientY);
    if (!p) return;
    if (phase === "candles") {
      strokeRef.current = { id: e.pointerId, ...p };
      blowAt(p);
      return;
    }
    if (phase !== "cook" || !acceptsDrop(dish.region, p.x, p.y)) return;
    strokeRef.current = { id: e.pointerId, ...p };
    place(current, clampToRegion(dish.region, p.x, p.y));
  };

  /** 手指滑過料理：小配料一路撒過去；滑過火焰一根一根吹熄 */
  const onFoodMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const stroke = strokeRef.current;
    if (!dish || !current || !stroke || stroke.id !== e.pointerId) return;
    const p = toFood(e.clientX, e.clientY);
    if (!p) return;
    if (phase === "candles") {
      blowAt(p);
      return;
    }
    const info = TOPPINGS[current];
    // 蠟燭和漢堡肉、冰淇淋球這種大的，一次放一個就好
    if (phase !== "cook" || info.candle || (info.size ?? 1) > 1) return;
    if (Math.hypot(p.x - stroke.x, p.y - stroke.y) < SPRINKLE_GAP || !acceptsDrop(dish.region, p.x, p.y, 0)) return;
    strokeRef.current = { id: e.pointerId, ...p };
    place(current, p);
  };

  const onFoodUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (strokeRef.current?.id === e.pointerId) strokeRef.current = null;
  };

  // ---------- 配料按鈕：點一下選起來，或直接拖到料理上 ----------

  const onTrayDown = (topping: ToppingId) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== "cook" || drag) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    audioManager.pop();
    audioManager.speak(TOPPINGS[topping].name);
    setSelected(topping);
    // 每單位幾 px：放到料理上多大，拖的時候就多大
    const unit = svgRef.current?.getScreenCTM()?.a ?? 1.5;
    setDrag({
      size: unit * 26 * (TOPPINGS[topping].size ?? 1),
      topping,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      again: topping === current,
    });
  };

  const onTrayMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_PX;
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
  };

  const onTrayUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag || drag.pointerId !== e.pointerId || !dish) return;
    setDrag(null);
    if (!drag.moved) {
      // 選好的再點一下：自己跳到料理上，不會瞄準的小小孩也做得出來
      if (drag.again) place(drag.topping, randomSpot(dish));
      return;
    }
    const p = toFood(e.clientX, e.clientY - LIFT);
    if (p && acceptsDrop(dish.region, p.x, p.y)) place(drag.topping, clampToRegion(dish.region, p.x, p.y));
  };

  const canUndo = items.length > 0 || cleared.length > 0;
  const undo = () => {
    audioManager.pop();
    if (itemsRef.current.length > 0) commit(undoItem(itemsRef.current));
    else {
      commit(cleared);
      setCleared([]);
    }
  };
  const restart = () => {
    audioManager.whoosh();
    setCleared(itemsRef.current);
    commit([]);
  };

  // ---------- 完成 / 蠟燭 ----------

  const celebrate = () => {
    if (!dish) return;
    setPhase("done");
    galleryStore.update((list) => addCreation(list, toCreation(Date.now(), dish.id, items)));
    audioManager.chime();
    setEater(order?.customer ?? randomFriend());
    let complete = true;
    if (order) {
      const status = orderStatus(order, items);
      complete = status.complete;
      setVerdict({ perfect: complete, missing: status.missing });
      statsStore.update((s) => recordServe(s, complete));
    }
    // 端上桌，客人一口一口吃
    for (let n = 1; n <= BITE_COUNT; n++) {
      const at = FIRST_BITE_MS + (n - 1) * BITE_MS;
      later(() => setMouthOpen(true), at - OPEN_MS);
      later(() => {
        setMouthOpen(false);
        setBites(n);
        audioManager.sand();
        buzz("tap");
      }, at);
    }
    later(() => {
      buzz("success");
      if (order) audioManager.speak(thanksText(order, items));
      else audioManager.playFile("/sounds/voices/great-job.mp3");
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect) engineRef.current?.confetti(rect.left + rect.width / 2, rect.top + rect.height / 3, 45);
    }, FIRST_BITE_MS + BITE_COUNT * BITE_MS - 300);
  };

  const playBirthday = () => {
    stopSong();
    const ctx = audioManager.context;
    const bus = audioManager.createMusicBus();
    if (!ctx || !bus) return;
    songBusRef.current = bus;
    const spb = 60 / HAPPY_BIRTHDAY.bpm;
    let t = ctx.currentTime + 0.3;
    for (const n of parseMelody(HAPPY_BIRTHDAY.melody)) {
      if (n.midi !== null) audioManager.scheduleNote(bus, midiToFreq(n.midi), t, n.beats * spb * 0.9);
      t += n.beats * spb;
    }
  };

  const finish = () => {
    if (!dish || items.length === 0) return;
    if (dish.id === "cake" && candleCount(items) > 0) {
      audioManager.ding();
      setLit(items.filter((p) => TOPPINGS[p.topping].candle).map((p) => p.key));
      setPhase("candles");
      playBirthday();
      return;
    }
    celebrate();
  };

  const blowOut = (keys: number[]) => {
    const left = lit.filter((k) => !keys.includes(k));
    if (left.length === lit.length) return;
    audioManager.whoosh();
    buzz("tap");
    setLit(left);
    setBlown((prev) => [...prev, ...keys]);
    if (left.length === 0) {
      stopSong();
      celebrate();
    }
  };

  const blowAt = (p: { x: number; y: number }) => {
    const key = candleAt(items, lit, p.x, p.y);
    if (key !== null) blowOut([key]);
  };

  if (showGallery) {
    return (
      <KitchenGallery
        gallery={gallery}
        onTap={() => audioManager.pop()}
        onRemove={(id) => {
          audioManager.whoosh();
          galleryStore.update((list) => removeCreation(list, id));
        }}
        onClose={() => {
          audioManager.pop();
          setShowGallery(false);
        }}
      />
    );
  }

  if (!dish) {
    return (
      <KitchenMenu
        served={stats.served}
        gallery={gallery}
        onServe={nextCustomer}
        onDish={openDish}
        onGallery={() => {
          audioManager.pop();
          setShowGallery(true);
        }}
      />
    );
  }

  // ---------- 做料理 ----------
  const status = order ? orderStatus(order, items) : null;
  const tray = trayOf(dish);
  const eaten = bites >= BITE_COUNT;

  const trayButton = (id: ToppingId) => (
    <button
      key={id}
      type="button"
      aria-label={TOPPINGS[id].name}
      aria-pressed={current === id}
      onPointerDown={onTrayDown(id)}
      onPointerMove={onTrayMove}
      onPointerUp={onTrayUp}
      onPointerCancel={() => setDrag(null)}
      onClick={(e) => {
        // 鍵盤按的：直接放上去
        if (e.detail !== 0) return;
        setSelected(id);
        place(id, randomSpot(dish));
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="toy kitchen-item"
      style={toneVars("white")}
    >
      <ToppingIcon id={id} size="100%" />
      {/* 客人點的配料：按鈕角落有一顆小愛心 */}
      {order?.want.includes(id) && (
        <span className="absolute -top-1 -right-1 block h-6 w-6">
          <HeartIcon />
        </span>
      )}
    </button>
  );

  return (
    <div className="kitchen select-none" data-phase={phase}>
      {/* 上方：料理名，或客人和點菜單 */}
      <header className="kitchen-top">
        {order ? (
          <>
            <button
              type="button"
              aria-label="再說一次要什麼"
              onClick={() => audioManager.speak(orderText(order))}
              className="block h-16 w-16 shrink-0"
            >
              <CustomerFace id={order.customer} mood={phase === "done" ? "happy" : "wait"} />
            </button>
            <div className="kitchen-order">
              {order.want.map((id) => (
                <span key={id} className="relative block h-10 w-10">
                  <ToppingIcon id={id} size="100%" />
                  {status?.have.includes(id) && (
                    <span className="absolute -bottom-1.5 -right-1.5 block h-6 w-6 animate-bounce-in">
                      <CheckIcon />
                    </span>
                  )}
                </span>
              ))}
            </div>
          </>
        ) : (
          <h1 className="text-2xl font-black">{dish.title}</h1>
        )}
      </header>

      {/* 流理台上的料理；做好以後客人坐到後面來吃 */}
      <div className="kitchen-food">
        {phase === "done" && (
          <div className="kitchen-seat">
            <div className="kitchen-guest">
              <div className={bites > 0 && !eaten ? "kitchen-chew" : ""}>
                <CustomerSeat id={eater} mood={mouthOpen ? "open" : bites > 0 ? "happy" : "wait"} />
              </div>
              {eaten &&
                [0, 1, 2].map((i) => (
                  <span key={i} className="kitchen-heart" style={{ left: `${[2, 76, 88][i]}%`, animationDelay: `${i * 0.35}s` }}>
                    <HeartIcon />
                  </span>
                ))}
            </div>
          </div>
        )}
        <svg
          ref={svgRef}
          viewBox={DISH_VIEWBOX[dish.id]}
          className="kitchen-dish"
          onPointerDown={onFoodDown}
          onPointerMove={onFoodMove}
          onPointerUp={onFoodUp}
          onPointerCancel={onFoodUp}
        >
          <DishArt id={dish.id} items={items} bites={bites} lit={lit} blown={blown} />
        </svg>
        {phase === "cook" && items.length === 0 && (
          <p className="kitchen-tip">{order ? "做客人想要的料理吧！" : `選配料，再點${dish.title}`}</p>
        )}
      </div>

      {/* 下面（橫拿在右邊）：配料架和按鈕 */}
      <div className="kitchen-panel">
        {phase === "cook" && (
          <>
            <div className="kitchen-shelf" style={{ "--cols": tray.length > 12 ? 5 : 4 } as React.CSSProperties}>
              {tray.map(trayButton)}
            </div>
            <div className="flex items-center gap-2.5">
              <ToyButton icon="undo" onClick={undo} disabled={!canUndo} className="min-h-14">
                上一步
              </ToyButton>
              <RoundButton label="重來" icon="trash" onClick={restart} disabled={items.length === 0} />
              <ToyButton icon="check" tone="green" onClick={finish} disabled={items.length === 0} className="min-h-14 flex-1 text-xl">
                {order ? "上菜" : "完成"}
              </ToyButton>
            </div>
          </>
        )}
        {phase === "candles" && (
          <div className="kitchen-talk">
            <p className="text-2xl font-black text-balance">生日快樂！點火焰吹熄蠟燭</p>
            <ToyButton size="lg" tone="blue" onClick={() => blowOut(lit)}>
              一起吹熄
            </ToyButton>
          </div>
        )}
        {phase === "done" && (
          <div className="kitchen-talk">
            <p className="text-2xl font-black text-balance">
              {!eaten
                ? "開動囉！"
                : !verdict
                  ? blown.length > 0
                    ? "生日快樂！好好吃！"
                    : "好好吃！"
                  : verdict.perfect
                    ? "就是我想要的！"
                    : "謝謝你！好好吃！"}
            </p>
            {/* 少了配料客人一樣開心，只是提醒下次加 */}
            {eaten && verdict && !verdict.perfect && (
              <p className="flex items-center gap-1.5 text-lg font-bold">
                下次加
                {verdict.missing.map((id) => (
                  <span key={id} className="block h-9 w-9">
                    <ToppingIcon id={id} size="100%" />
                  </span>
                ))}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-3">
              {order ? (
                <ToyButton tone="teal" icon="next" onClick={nextCustomer} className="min-h-16 text-lg">
                  下一位客人
                </ToyButton>
              ) : (
                <ToyButton
                  tone="orange"
                  className="min-h-16 text-lg"
                  icon="restart"
                  onClick={() => {
                    audioManager.pop();
                    reset();
                  }}
                >
                  再做一個
                </ToyButton>
              )}
              <ToyButton icon="grid" onClick={toMenu} className="min-h-16 text-lg">
                回廚房
              </ToyButton>
            </div>
          </div>
        )}
      </div>

      {/* 拖曳中的配料 */}
      {drag?.moved && (
        <div
          className="fixed z-40 pointer-events-none"
          style={{ left: drag.x - drag.size / 2, top: drag.y - LIFT - drag.size / 2, width: drag.size, height: drag.size }}
        >
          <ToppingIcon id={drag.topping} size="100%" />
        </div>
      )}
      <ParticleCanvas engineRef={engineRef} />
    </div>
  );
}
