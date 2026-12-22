"use client";

import { ANIMALS } from "@/components/svg/animals";
import { CatchIcon } from "@/components/toddler/fishing/CatchIcon";
import { Sheet } from "@/components/ui/kit";
import type { CatchKind } from "@/lib/fishing/fishingLogic";
import { HATCHLINGS, type DinoKind, type Hatchling } from "@/lib/hatch/hatch";
import { DinoArt } from "./DinoArt";
import { babySfx } from "./babySfx";

/** 蛋裡孵出來的動物圖（蛋裡、草地上、朋友簿共用） */
export function HatchlingArt({ h, size }: { h: Hatchling; size: number }) {
  if (h.kind === "sea") return <CatchIcon kind={h.name as CatchKind} size={size} />;
  if (h.kind === "dino") return <DinoArt kind={h.name as DinoKind} size={size} />;
  const Comp = ANIMALS.find((a) => a.name === h.name)?.component;
  return Comp ? <Comp size={size} /> : null;
}

const HOP: Keyframe[] = [
  { transform: "translateY(0) scale(1)" },
  { transform: "translateY(-16%) scale(1.12, 0.94)", offset: 0.4 },
  { transform: "translateY(0) scale(1)" },
];
const SHY: Keyframe[] = [
  { transform: "rotate(0)" },
  { transform: "rotate(-8deg)" },
  { transform: "rotate(8deg)" },
  { transform: "rotate(0)" },
];

/** 朋友簿：孵過的動物有顏色、點了會叫；還沒孵過的是影子 */
export function FriendSheet({
  friends,
  onCall,
  onClose,
}: {
  friends: number[];
  onCall: (h: Hatchling) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="我的朋友" wide onClose={onClose}>
      <p className="mb-3 font-bold opacity-75">
        認識 {friends.length} 個，還有 {HATCHLINGS.length - friends.length} 個躲在蛋裡
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
        {HATCHLINGS.map((h, i) => {
          const met = friends.includes(i);
          return (
            <button
              key={`${h.kind}-${h.name}`}
              type="button"
              aria-label={met ? h.label : "還沒認識的朋友"}
              onClick={(e) => {
                e.currentTarget.firstElementChild?.animate(met ? HOP : SHY, { duration: 420, easing: "ease-out" });
                if (met) onCall(h);
                else babySfx.peep();
              }}
              className={`rounded-2xl p-2 flex flex-col items-center ${met ? "bg-[#FFF3CC]" : "bg-ink/5"}`}
            >
              <span
                className="block w-full max-w-20 aspect-square [&>svg]:w-full [&>svg]:h-full"
                style={met ? undefined : { filter: "brightness(0)", opacity: 0.16 }}
              >
                <HatchlingArt h={h} size={72} />
              </span>
              <span className="text-xs font-black leading-tight text-center">{met ? h.label : "？"}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
