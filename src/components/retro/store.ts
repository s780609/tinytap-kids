/** localStorage 紀錄（最高分、最遠關卡…）：給 useSyncExternalStore 用，四款懷舊遊戲共用 */
export function makeStore<V>(key: string, parse: (raw: string | null) => V, fallback: V) {
  let cache: V | null = null;
  const listeners = new Set<() => void>();
  return {
    get(): V {
      if (cache === null) {
        try {
          cache = parse(localStorage.getItem(key));
        } catch {
          cache = fallback;
        }
      }
      return cache;
    },
    server: (): V => fallback,
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    save(next: V) {
      cache = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // localStorage 可能無法使用，至少這次遊玩期間還記得
      }
      listeners.forEach((l) => l());
    },
  };
}
