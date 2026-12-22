import { MenuShell } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { CustomerFace, HeartIcon } from "@/components/toddler/kitchen/Customers";
import { DISH_TONES, DishThumb, PREVIEWS } from "@/components/toddler/kitchen/DishThumb";
import { CUSTOMERS, DISHES, creationItems, type Creation } from "@/lib/kitchen/kitchen";

/** 廚房首頁：幫客人做、選一道料理自己做、看做過的作品 */
export default function KitchenMenu({
  served,
  gallery,
  onServe,
  onDish,
  onGallery,
}: {
  served: number;
  gallery: Creation[];
  onServe: () => void;
  onDish: (i: number) => void;
  onGallery: () => void;
}) {
  return (
    <MenuShell
      title="小小廚房"
      hint="選一道料理來做"
      scene="kitchen"
      aside={
        <button
          type="button"
          onClick={onServe}
          className="toy flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-3xl px-4 py-3"
          style={toneVars("teal")}
        >
          <span className="flex -space-x-2">
            {CUSTOMERS.map((c) => (
              <span key={c.id} className="block h-12 w-12 rounded-full bg-white p-1">
                <CustomerFace id={c.id} mood="happy" />
              </span>
            ))}
          </span>
          <span className="flex flex-col items-start">
            <span className="text-2xl leading-tight font-black">客人點餐</span>
            <span className="flex items-center gap-1.5 text-sm font-bold">
              <span className="block h-4 w-4">
                <HeartIcon color="#fff" />
              </span>
              送了 {served} 份
            </span>
          </span>
        </button>
      }
    >
      <div className="kitchen-menu">
        {DISHES.map((d, i) => (
          <button key={d.id} type="button" onClick={() => onDish(i)} className="toy kitchen-tile" style={toneVars(DISH_TONES[d.id])}>
            <span className="kitchen-tile-art">
              <DishThumb dish={d.id} items={PREVIEWS[d.id]} />
            </span>
            <span>{d.title}</span>
          </button>
        ))}
        {/* 五道料理加上作品簿剛好六格，每一格一樣大 */}
        <button type="button" onClick={onGallery} className="toy kitchen-tile" style={toneVars("white")}>
          <span className="kitchen-tile-art kitchen-tile-book">
            {gallery.length === 0 ? (
              <span className="opacity-35">
                <DishThumb dish="pancake" items={[]} />
              </span>
            ) : (
              gallery.slice(0, 4).map((c) => (
                <span key={c.id}>
                  <DishThumb dish={c.dish} items={creationItems(c)} />
                </span>
              ))
            )}
          </span>
          <span>我的作品</span>
        </button>
      </div>
    </MenuShell>
  );
}
