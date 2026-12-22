"use client";

import { usePathname, useRouter } from "next/navigation";
import HoldButton from "@/components/ui/HoldButton";
import { Icon } from "@/components/ui/icons";

/** 左上角的返回鍵，每個遊戲都在同一個位置（上、左各 12px，直徑 56px） */
export default function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  // 回到上一層路徑：/toddler/fishing → /toddler，/toddler → /
  const parentPath = pathname.replace(/\/[^/]+\/?$/, "") || "/";

  return (
    <HoldButton
      onHold={() => router.push(parentPath)}
      label="按住返回上一頁"
      hint="按住返回"
      className="!fixed top-[calc(12px+var(--sat))] left-[calc(12px+var(--sal))] z-40"
    >
      <Icon name="back" size={28} />
    </HoldButton>
  );
}
