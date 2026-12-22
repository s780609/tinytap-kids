import { Star } from "@/components/ui/icons";
import { MenuShell, ToyButton } from "@/components/ui/kit";
import { TONES, toneVars } from "@/components/ui/tones";
import { Sticker } from "@/components/toddler/counting/CountingArt";
import { LEVEL_TONES } from "@/components/toddler/counting/levelTones";
import { LEVELS, stickerCount, type LevelId, type Progress } from "@/lib/counting/counting";

/** 選關卡，也是貼紙簿：過關的關卡貼上彩色貼紙 */
export default function LevelPicker({
  current,
  progress,
  onPick,
  onClose,
}: {
  current: LevelId;
  progress: Progress;
  onPick: (id: LevelId) => void;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 z-30 menu-fade">
      <MenuShell
        title="選關卡"
        hint={`貼紙 ${stickerCount(progress)} / ${LEVELS.length} 張`}
        scene="sunset"
        right={
          <span className="flex items-center gap-1 text-xl font-black" aria-label={`一共 ${progress.stars} 顆星`}>
            <Star size={28} />
            {progress.stars}
          </span>
        }
        aside={
          <ToyButton icon="play" tone="green" onClick={onClose}>
            繼續玩
          </ToyButton>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {LEVELS.map((l) => {
            const tone = LEVEL_TONES[l.id];
            const on = l.id === current;
            return (
              <button
                key={l.id}
                type="button"
                aria-current={on || undefined}
                onClick={() => onPick(l.id)}
                className="toy flex flex-col items-center gap-1 rounded-3xl p-2.5"
                style={toneVars(on ? tone : "white")}
              >
                <span className="block w-[min(100%,5.5rem)] lg:w-36 aspect-square">
                  <Sticker id={l.sticker} color={TONES[tone].face} earned={(progress.done[l.id] ?? 0) > 0} />
                </span>
                <span className="text-base lg:text-xl leading-tight font-black whitespace-nowrap">{l.title}</span>
              </button>
            );
          })}
        </div>
      </MenuShell>
    </div>
  );
}
