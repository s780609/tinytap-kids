/**
 * 小小廚房存在 localStorage 的兩份資料（點餐紀錄、作品收藏），
 * 包成 useSyncExternalStore 可以訂閱的樣子。
 */
import {
  GALLERY_KEY,
  STATS_KEY,
  emptyStats,
  parseGallery,
  parseStats,
  type Creation,
  type KitchenStats,
} from "@/lib/kitchen/kitchen";
import { createStore } from "@/lib/utils/localStore";

export const statsStore = createStore<KitchenStats>(STATS_KEY, parseStats, emptyStats());
export const galleryStore = createStore<Creation[]>(GALLERY_KEY, parseGallery, []);
