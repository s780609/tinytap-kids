/** 「安裝到主畫面」：瀏覽器的安裝事件只會來一次，先收起來給家長設定用 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

let saved: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function listenForInstall(): () => void {
  const onPrompt = (e: Event) => {
    e.preventDefault();
    saved = e as InstallPromptEvent;
    notify();
  };
  const onInstalled = () => {
    saved = null;
    notify();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export const subscribeInstall = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** prompt：可以直接跳安裝視窗；ios：要自己從分享選單加；none：已經裝好或不支援 */
export function installState(): "prompt" | "ios" | "none" {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "none";
  if (saved) return "prompt";
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "none";
}

export async function askInstall(): Promise<void> {
  const e = saved;
  if (!e) return;
  saved = null;
  await e.prompt();
  notify();
}
