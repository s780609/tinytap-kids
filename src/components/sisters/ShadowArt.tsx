import { infoOf, type ShadowId } from "@/lib/sisters/shadow";
import type { ItemId } from "@/lib/sisters/dress";
import type { ThingId } from "@/lib/sisters/put";
import { Animal } from "./BubbleArt";
import { ItemIcon } from "./DressArt";
import { Thing } from "./PutArt";

/** 影子和東西是同一張圖，影子只是用 CSS 塗黑 */
export function ShadowThing({ id }: { id: ShadowId }) {
  const { kind } = infoOf(id);
  if (kind === "animal") return <Animal name={id} />;
  if (kind === "wear" || id === "teddy") return <ItemIcon id={id as ItemId} />;
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <Thing id={id as ThingId} />
    </svg>
  );
}

/** 猜猜看的布幕兩旁 */
export const Curtains = () => (
  <svg viewBox="0 0 300 300" preserveAspectRatio="none" className="shadow-curtains" aria-hidden>
    <path d="M0 0h52q6 90-18 170Q22 230 26 300H0z" fill="#E0564A" />
    <path d="M300 0h-52q-6 90 18 170 12 60 8 130h26z" fill="#E0564A" />
    <path d="M16 20v270M34 20q2 90-10 170M284 20v270M266 20q-2 90 10 170" stroke="#B83C36" strokeWidth="5" fill="none" />
    <path d="M0 0h300v22q-25 22-50 0-25 22-50 0-25 22-50 0-25 22-50 0-25 22-50 0-25 22-50 0z" fill="#F2766A" />
    <path d="M14 186h24M262 186h24" stroke="#FFCA3A" strokeWidth="9" strokeLinecap="round" />
  </svg>
);

/** 布後面的草地 */
export const Meadow = () => (
  <svg viewBox="0 0 300 300" preserveAspectRatio="none" className="shadow-meadow" aria-hidden>
    <path d="M0 0h300v300H0z" fill="#A9E0FA" />
    <path d="M0 214q80-30 160-6t140-8v100H0z" fill="#8FD67E" />
  </svg>
);
