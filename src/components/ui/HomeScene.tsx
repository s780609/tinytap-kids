import type { GameMode } from "@/lib/menu/games";

/** 首頁底下那一整片風景：姊妹是有小房子的山坡、寶寶是草地、幼兒是遊樂園、懷舊是晚上的電玩街 */
const SKY: Record<GameMode, string> = {
  sisters: "linear-gradient(#D9C9FF, #FFE6EF 70%)",
  baby: "linear-gradient(#BDE6FF, #E9F8E4 70%)",
  toddler: "linear-gradient(#8ED1FF, #D8F1FF 65%)",
  retro: "linear-gradient(#14173F, #2E2F72 70%)",
};

function Wheel() {
  const cabins = ["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD", "#F0629B", "#FF8A3D", "#17A8A3", "#8465E8"];
  return (
    <g transform="translate(318 96)">
      <path d="M0 0l-36 104M0 0l36 104" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <circle r="66" fill="none" stroke="#fff" strokeWidth="5" />
      {cabins.map((c, i) => {
        const a = (i * Math.PI) / 4;
        const x = Math.round(Math.cos(a) * 66);
        const y = Math.round(Math.sin(a) * 66);
        return (
          <g key={c}>
            <path d={`M0 0L${x} ${y}`} stroke="#fff" strokeWidth="2.5" />
            <circle cx={x} cy={y} r="11" fill={c} />
          </g>
        );
      })}
      <circle r="9" fill="#FFCA3A" />
    </g>
  );
}

function Tent({ x, c }: { x: number; c: string }) {
  return (
    <g transform={`translate(${x} 150)`}>
      <path d="M0-34v-14l16 5-16 6" fill="#FFCA3A" stroke="#fff" strokeWidth="2" />
      <path d="M-46 8Q-14-6 0-36 14-6 46 8z" fill={c} />
      <path d="M-14 8Q-6-8 0-36 6-8 14 8z" fill="#fff" />
      <path d="M-40 8h80v44h-80z" fill="#fff" />
      <path d="M-40 8h16v44h-16zM-8 8H8v44H-8zM24 8h16v44H24z" fill={c} />
    </g>
  );
}

const LAND: Record<GameMode, React.ReactNode> = {
  sisters: (
    <>
      <path d="M0 130q90-46 200-10t200-20v100H0z" fill="#C6E7B0" />
      <g transform="translate(300 72)">
        <path d="M-34 0h68v52h-68z" fill="#fff" />
        <path d="M-46 4L0-36 46 4z" fill="#F0629B" />
        <path d="M-9 52V26q0-10 9-10t9 10v26z" fill="#8465E8" />
        <path d="M-27 12h12v12h-12zM15 12h12v12H15z" fill="#FFCA3A" />
      </g>
      <path d="M0 164q110-34 220-8t180-14v58H0z" fill="#93D07E" />
    </>
  ),
  baby: (
    <>
      <path d="M0 116Q90 60 200 112T400 96v104H0z" fill="#BFE6A8" />
      <path d="M0 150q110-46 220-8t180-10v68H0z" fill="#93D07E" />
    </>
  ),
  toddler: (
    <>
      <path d="M0 140q100-50 210-16t190-20v96H0z" fill="#A9DE96" />
      <Wheel />
      <Tent x={70} c="#F2545B" />
      <Tent x={176} c="#8465E8" />
      <path d="M0 176q110-16 220-4t180-6v34H0z" fill="#6FBF6B" />
    </>
  ),
  retro: (
    <>
      <path
        d="M0 104h34V76h40v44h28V60h44v64h26V88h38v28h34V48h42v72h30V82h44v40h40v78H0z"
        fill="#23265F"
      />
      <path d="M0 138h52v-22h48v26h62v-34h44v34h70v-28h50v30h74v56H0z" fill="#1A1C4C" />
      <g fill="#FFCA3A">
        <path d="M46 88h6v7h-6zM114 74h6v7h-6zM128 92h6v7h-6zM256 62h6v7h-6zM270 80h6v7h-6zM336 96h6v7h-6zM186 100h6v7h-6z" />
      </g>
      <path d="M0 170h400" stroke="#F0629B" strokeWidth="4" />
      <path d="M0 180h400" stroke="#17A8A3" strokeWidth="3" />
    </>
  ),
};

export default function HomeScene({ mode }: { mode: GameMode }) {
  return (
    <div className="absolute inset-0 -z-10" style={{ background: SKY[mode] }} aria-hidden>
      <svg
        viewBox="0 0 400 200"
        preserveAspectRatio="xMidYMax slice"
        className="absolute bottom-0 inset-x-0 w-full h-[46%]"
      >
        {LAND[mode]}
      </svg>
    </div>
  );
}
