"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { Icon } from "@/components/ui/icons";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import {
  CART_AT,
  MAX_COINS,
  SCANNER_AT,
  SHELF,
  coinAt,
  countOf,
  goodsName,
  money,
  newCustomer,
  numberWord,
  pay,
  price,
  scan,
  scannedCount,
  stepOf,
  take,
  wish,
  type GoodsId,
  type MarketState,
  type MarketStep,
} from "@/lib/sisters/market";
import { palName, type Pt } from "@/lib/sisters/pals";
import DragItem, { type Spot } from "./DragItem";
import { GoodsIcon, MarketScene, MarketStepIcon } from "./MarketArt";
import { Thing } from "./PutArt";
import { say, sisterSfx } from "./sisterSfx";

const STEPS = [
  { id: "shop", name: "找東西" },
  { id: "scan", name: "結帳" },
  { id: "pay", name: "付錢" },
] as const;

const SLIDE_MS = 700;
/** 做完一步停一下再換 */
const PAUSE_MS = 1300;
const BYE_MS = 4200;

/** 第一位固定，只買兩種 */
const FIRST: MarketState = newCustomer(null, () => 0.45);
const ask = (s: MarketState) => `${palName(s.pal)}要買${wish(s)}`;

/** 小小超市（快 4 歲）：照圖片清單找東西、刷條碼、數金幣付錢 */
export default function MarketGame() {
  const { settings } = useSettings();
  const svgRef = useRef<SVGSVGElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const [market, setMarket] = useState<MarketState>(FIRST);
  const marketRef = useRef(FIRST);
  /** 畫面上的步驟；規則已經到下一步時，畫面會晚一點才換 */
  const [step, setStep] = useState<MarketStep>("shop");
  const stepRef = useRef<MarketStep>("shop");
  const [slide, setSlide] = useState<"in" | "" | "out">("in");
  const [oops, setOops] = useState(0);
  const [sad, setSad] = useState(false);
  const sadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => {
      setSlide("");
      say(ask(FIRST));
    }, SLIDE_MS);
    return () => {
      clearTimeout(id);
      if (sadTimer.current) clearTimeout(sadTimer.current);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  const put = (s: MarketState) => {
    marketRef.current = s;
    setMarket(s);
  };
  const go = (s: MarketStep) => {
    stepRef.current = s;
    setStep(s);
  };

  const nextCustomer = () => {
    setSlide("out");
    later(() => {
      const s = newCustomer(marketRef.current, Math.random);
      put(s);
      go("shop");
      setSlide("in");
      later(() => {
        setSlide("");
        say(ask(s));
      }, SLIDE_MS);
    }, SLIDE_MS);
  };

  /** 這一步做完了：叮、停一下、換下一步 */
  const advance = (s: MarketState) => {
    const next = stepOf(s);
    if (next === stepRef.current) return;
    buzz("success");
    if (next === "done") {
      go("done");
      later(() => {
        babySfx.fanfare();
        say("謝謝你，再見！");
      }, 500);
      later(() => void audioManager.playFile("/sounds/feedback/clap.mp3"), 1100);
      later(nextCustomer, BYE_MS);
      return;
    }
    later(() => {
      sisterSfx.yum();
      say(next === "scan" ? "都找到了！" : `一共${money(price(s))}`);
    }, 550);
    later(() => {
      go(next);
      say(next === "scan" ? "一樣一樣刷，嗶" : `數${price(s)}個金幣給我`);
    }, 550 + PAUSE_MS);
  };

  const toScreen = (p: Pt): Spot | null => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return null;
    return { x: p.x * m.a + m.e, y: p.y * m.d + m.f };
  };
  /** 放回下面的架子就不算 */
  const target = (at: Spot | null): Spot | null => {
    const s = marketRef.current;
    const now = stepRef.current;
    const tray = trayRef.current?.getBoundingClientRect();
    if (slide || stepOf(s) !== now || !tray) return null;
    if (at && at.x > tray.left && at.x < tray.right && at.y > tray.top && at.y < tray.bottom) return null;
    return toScreen(now === "shop" ? CART_AT : now === "scan" ? SCANNER_AT : coinAt(s.paid, price(s)));
  };

  const toCart = (id: GoodsId) => {
    const r = take(marketRef.current, id);
    if (r.result !== "ok") {
      if (stepOf(marketRef.current) !== "shop") return;
      sisterSfx.notYet();
      buzz();
      say(r.result === "no" ? `清單上沒有${goodsName(id)}喔` : `${goodsName(id)}夠了`);
      setOops((n) => n + 1);
      setSad(true);
      if (sadTimer.current) clearTimeout(sadTimer.current);
      sadTimer.current = setTimeout(() => setSad(false), 900);
      return;
    }
    put(r.state);
    sisterSfx.drop("soft");
    buzz();
    const got = r.state.list.find((x) => x.id === id);
    if (got) say(countOf(id, got.got));
    if (got && got.got === got.need) later(() => audioManager.ding(), 150);
    advance(r.state);
  };

  const toScanner = (key: number) => {
    const s = scan(marketRef.current, key);
    if (s === marketRef.current) return;
    put(s);
    sisterSfx.beep(true);
    buzz();
    say(numberWord(scannedCount(s)));
    advance(s);
  };

  const toTill = () => {
    const s = pay(marketRef.current);
    if (s === marketRef.current) return;
    put(s);
    sisterSfx.drop("coin");
    buzz();
    say(numberWord(s.paid));
    advance(s);
  };

  const at = STEPS.findIndex((s) => s.id === step);
  const title = { shop: "找一找", scan: "刷一刷", pay: "數金幣", done: "謝謝光臨！" }[step];

  return (
    <div className="clinic clinic-exam market" data-step={step} onContextMenu={(e) => e.preventDefault()}>
      <div className="market-wall" aria-hidden />
      <header className="clinic-head">
        <ol className="clinic-steps" aria-label="步驟">
          {STEPS.map((s, i) => {
            const passed = step === "done" || i < at;
            return (
              <li key={s.id} className="clinic-step" data-on={i === at || undefined} aria-label={`${s.name}${passed ? "，做好了" : ""}`}>
                <MarketStepIcon step={s.id} />
                {passed && (
                  <span className="clinic-check">
                    <Icon name="check" size={16} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        {step === "shop" ? (
          <>
            <h1 className="sr-only">{title}</h1>
            <ul key={oops} className="market-list" data-oops={oops > 0 || undefined} aria-label="購物清單">
              {market.list.map((x) => (
                <li key={x.id} data-done={x.got >= x.need || undefined} aria-label={`${countOf(x.id, x.need)}，拿了 ${x.got} 個`}>
                  <GoodsIcon id={x.id} />
                  <span className="market-dots" aria-hidden>
                    {Array.from({ length: x.need }, (_, i) => (
                      <i key={i} data-on={i < x.got || undefined} />
                    ))}
                  </span>
                  {x.got >= x.need && (
                    <span className="clinic-check">
                      <Icon name="check" size={16} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <h1 className="clinic-title" aria-live="polite">
            {title}
          </h1>
        )}
      </header>

      <div className="clinic-stage">
        <button
          key={market.served}
          type="button"
          className="put-art"
          data-phase={slide || undefined}
          aria-label={step === "shop" ? `${ask(market)}，點一下再聽一次` : title}
          onClick={() => {
            if (step === "shop") say(ask(market));
            else sisterSfx.giggle();
            buzz();
          }}
        >
          <svg ref={svgRef} viewBox="0 0 300 330" aria-hidden>
            <MarketScene s={market} step={step} mood={step === "done" ? "laugh" : sad ? "sad" : "smile"} />
          </svg>
        </button>
        {step === "done" && (
          <div className="feed-hearts" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <svg key={i} viewBox="0 0 24 24" style={{ left: `${12 + i * 17}%`, animationDelay: `${i * 0.12 + 0.4}s` }}>
                <path d="M12 21C-2 12 3 3 8 3q3 0 4 3 1-3 4-3c5 0 10 9-4 18z" fill="#F0629B" />
              </svg>
            ))}
          </div>
        )}
      </div>

      <div ref={trayRef} className="clinic-tray market-shelf">
        {step === "shop" &&
          market.shelf.map((id) => (
            <DragItem key={`${market.served}${id}`} label={goodsName(id)} className="clinic-tool" onGrab={() => say(goodsName(id))} onDrop={target} onArrive={() => toCart(id)}>
              <GoodsIcon id={id} />
            </DragItem>
          ))}
        {step === "scan" &&
          market.cart.map((c) =>
            c.scanned ? (
              <span key={c.key} className="clinic-tool" />
            ) : (
              <DragItem key={c.key} label={goodsName(c.id)} className="clinic-tool" onDrop={target} onArrive={() => toScanner(c.key)}>
                <GoodsIcon id={c.id} />
              </DragItem>
            )
          )}
        {/* 補滿六格，架子才不會忽高忽低 */}
        {step === "scan" && Array.from({ length: SHELF - market.cart.length }, (_, i) => <span key={`gap${i}`} className="clinic-tool" />)}
        {step === "pay" &&
          Array.from({ length: MAX_COINS }, (_, i) => (
            <DragItem key={i} label="金幣" className="clinic-tool" onDrop={target} onArrive={toTill}>
              <svg viewBox="0 0 100 100" aria-hidden>
                <Thing id="coin" />
              </svg>
            </DragItem>
          ))}
        {step === "done" && Array.from({ length: MAX_COINS }, (_, i) => <span key={i} className="clinic-tool" />)}
      </div>
    </div>
  );
}
