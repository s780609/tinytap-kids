import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { toneVars, type Tone } from "@/components/ui/tones";

/**
 * 躲貓貓、敲敲蛋、擦窗戶共用的標題列（外面包 .baby-layout）。
 * 標題是給大人看的，只佔返回鍵那一排；橫拿手機時整條收到左邊、只留按鈕，把高度讓給遊戲。
 */
export default function BabyBar({
  title,
  note,
  children,
}: {
  title: string;
  /** 標題下面一句話（孵出誰了） */
  note?: string;
  /** 右邊的圓鈕（橫拿時在左下角） */
  children?: ReactNode;
}) {
  return (
    <header className="baby-bar">
      <div className="baby-bar-title">
        <h1 className={note ? "text-sm opacity-70" : "text-xl"}>{title}</h1>
        {note && (
          <p key={note} className="text-xl leading-tight animate-bounce-in">
            {note}
          </p>
        )}
      </div>
      <div className="baby-bar-side">{children}</div>
    </header>
  );
}

interface PressButtonProps extends Omit<ComponentProps<"button">, "onClick" | "onPointerDown"> {
  onPress: () => void;
}

/** 寶寶手指常常一邊滑一邊按，等不到 click：手指一碰就動作，鍵盤照樣能用 */
export function PressButton({ onPress, ...rest }: PressButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      onPointerDown={(e) => {
        e.stopPropagation();
        onPress();
      }}
      onClick={(e) => {
        if (e.detail === 0) onPress();
      }}
    />
  );
}

/** 標題列上的圓鈕，跟返回鍵一樣大；badge 是右上角的小數字 */
export function BarButton({
  label,
  icon,
  tone,
  badge,
  ...rest
}: Omit<PressButtonProps, "children" | "className" | "style"> & {
  label: string;
  icon: IconName;
  tone: Tone;
  badge?: number;
}) {
  return (
    <PressButton
      {...rest}
      aria-label={label}
      className="toy relative w-14 h-14 rounded-full flex items-center justify-center"
      style={toneVars(tone)}
    >
      <Icon name={icon} size={28} />
      {!!badge && (
        <span className="absolute -top-1 -right-1 min-w-6 h-6 px-1 rounded-full bg-white text-ink text-sm font-black flex items-center justify-center shadow">
          {badge}
        </span>
      )}
    </PressButton>
  );
}
