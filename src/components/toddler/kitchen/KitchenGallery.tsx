import { useState } from "react";
import { MenuShell, Sheet, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { DishThumb } from "@/components/toddler/kitchen/DishThumb";
import { creationItems, getDish, type Creation } from "@/lib/kitchen/kitchen";

/** 做過的料理；點一個看大圖，不要的可以丟掉 */
export default function KitchenGallery({
  gallery,
  onTap,
  onRemove,
  onClose,
}: {
  gallery: Creation[];
  /** 點東西的聲音 */
  onTap: () => void;
  onRemove: (id: number) => void;
  onClose: () => void;
}) {
  const [viewing, setViewing] = useState<Creation | null>(null);
  return (
    <MenuShell
      title="我的作品"
      hint={`${gallery.length} 個`}
      scene="kitchen"
      aside={
        <ToyButton icon="back" tone="orange" onClick={onClose}>
          回廚房
        </ToyButton>
      }
    >
      {gallery.length === 0 ? (
        <div className="flex flex-col items-center gap-3 pt-6 text-center text-lg font-bold">
          <span className="block w-44 opacity-40">
            <DishThumb dish="pancake" items={[]} />
          </span>
          <p>做好的料理會放在這裡</p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(clamp(100px,17vw,170px),1fr))] gap-3">
          {gallery.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={getDish(c.dish).title}
              onClick={() => {
                onTap();
                setViewing(c);
              }}
              className="toy aspect-square rounded-3xl p-2"
              style={toneVars("white")}
            >
              <DishThumb dish={c.dish} items={creationItems(c)} />
            </button>
          ))}
        </div>
      )}
      {viewing && (
        <Sheet title={getDish(viewing.dish).title} onClose={() => setViewing(null)}>
          <span className="mx-auto block h-[min(46dvh,340px)]">
            <DishThumb dish={viewing.dish} items={creationItems(viewing)} />
          </span>
          <div className="mt-3 flex justify-center">
            <ToyButton
              icon="trash"
              onClick={() => {
                onRemove(viewing.id);
                setViewing(null);
              }}
            >
              丟掉
            </ToyButton>
          </div>
        </Sheet>
      )}
    </MenuShell>
  );
}
