import { createElement } from "react";
import { ANIMALS } from "@/components/svg/animals";

const artOf = (name: string) => (ANIMALS.find((a) => a.name === name) ?? ANIMALS[0]).component;

export const Animal = ({ name }: { name: string }) => createElement(artOf(name));

export const BubbleBack = ({ tint }: { tint: number }) => (
  <svg viewBox="0 0 100 100" className="bub-back" aria-hidden>
    <circle cx="50" cy="50" r="47" fill={["#DDF4FF", "#FFE3F0", "#EDE6FF"][tint % 3]} opacity="0.75" />
  </svg>
);
export const BubbleFront = ({ tint }: { tint: number }) => (
  <svg viewBox="0 0 100 100" className="bub-front" aria-hidden>
    <circle cx="50" cy="50" r="47" fill="none" stroke="#fff" strokeWidth="4" />
    <path d="M16 44Q20 20 42 14" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
    <circle cx="14" cy="56" r="3.5" fill="#fff" />
    <path d="M84 62q-6 16-20 22" fill="none" stroke={["#8CC8FF", "#FF9DBF", "#B9A6F5"][tint % 3]} strokeWidth="5" strokeLinecap="round" />
  </svg>
);

/** 一顆泡泡（大小跟著外框），裡面可以坐一隻動物 */
export function BubbleArt({ animal, tint = 0 }: { animal: string | null; tint?: number }) {
  return (
    <>
      <BubbleBack tint={tint} />
      {animal && (
        <span className="bub-rider">
          <Animal name={animal} />
        </span>
      )}
      <BubbleFront tint={tint} />
    </>
  );
}

/** 破掉的水花 */
export const Splash = () => (
  <svg viewBox="-60 -60 120 120" aria-hidden>
    {Array.from({ length: 10 }, (_, i) => (
      <g key={i} transform={`rotate(${i * 36})`}>
        <circle cy="-44" r={i % 2 ? 5 : 8} fill={["#fff", "#8CC8FF", "#FF9DBF"][i % 3]} />
      </g>
    ))}
  </svg>
);

const SKIES: Record<string, { sky: string; far: string; near: string; sun: string }> = {
  friends: { sky: "#A9E0FA", far: "#C5EDB2", near: "#8FD67E", sun: "#FFE48A" },
  farm: { sky: "#FFE0B0", far: "#F3E08A", near: "#A9D977", sun: "#FF9F5A" },
  jungle: { sky: "#A8E6D3", far: "#7FD0A0", near: "#4FB87C", sun: "#FFE48A" },
};
export const groundOf = (id: string) => SKIES[id].near;

export function BubbleSky({ id }: { id: string }) {
  const c = SKIES[id];
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <path d="M0-300h400v600H0z" fill={c.sky} />
      <circle cx="262" cy="54" r="24" fill={c.sun} />
      {id === "farm" && (
        <g>
          <path d="M150 196v-44l26-20 26 20v44z" fill="#E0564A" />
          <path d="M146 154l30-24 30 24" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
          <path d="M166 196v-24h20v24z" fill="#fff" />
        </g>
      )}
      {id === "jungle" && (
        <g>
          <path d="M136 210q8-60-2-96M262 210q-8-50 4-84" stroke="#8A5A2C" strokeWidth="10" fill="none" />
          <g fill="#38A36A">
            <path d="M134 116q-34-22-50 6 26-6 50-6zM134 116q34-22 50 6-26-6-50-6zM134 116q-10-32-36-30 20 10 36 30zM134 116q10-32 36-30-20 10-36 30z" />
            <path d="M266 128q-34-22-50 6 26-6 50-6zM266 128q34-22 50 6-26-6-50-6zM266 128q-10-32-36-30 20 10 36 30zM266 128q10-32 36-30-20 10-36 30z" />
          </g>
        </g>
      )}
      <path d="M0 200q90-36 200-10t200-14v124H0z" fill={c.far} />
    </svg>
  );
}
