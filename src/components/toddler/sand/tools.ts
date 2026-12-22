import { TOOL_PROFILES, type ToolProfile } from "@/lib/sand/sandGrid";
import { PLACEABLE_TOYS, type ToyKind } from "@/lib/sand/sandToys";

/** 手上拿的工具：按在沙盤上會做什麼 */
export type Mode =
  | { kind: "hand" }
  | { kind: "pour"; dyed: boolean }
  | { kind: "water" }
  | { kind: "mold"; tool: ToolProfile }
  | { kind: "toy"; toy: ToyKind }
  | { kind: "crab" };

/** 按一下就發生的事 */
export type Action = "wave" | "rain" | "sun";

export type SandTool = { id: string; label: string } & ({ mode: Mode } | { action: Action });

export interface ToolGroup {
  id: string;
  label: string;
  /** 分類的圖用哪一個工具代表 */
  icon: string;
  tools: SandTool[];
}

const molds: SandTool[] = TOOL_PROFILES.map((t) => ({ id: t.id, label: t.label, mode: { kind: "mold", tool: t } }));

export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: "sand",
    label: "玩沙",
    icon: "pour",
    tools: [
      { id: "hand", label: "挖沙", mode: { kind: "hand" } },
      { id: "pour", label: "倒沙", mode: { kind: "pour", dyed: false } },
      { id: "dye", label: "彩色沙", mode: { kind: "pour", dyed: true } },
      ...molds.filter((t) => t.id === "flat"),
    ],
  },
  {
    id: "water",
    label: "水",
    icon: "water",
    tools: [
      { id: "water", label: "澆水", mode: { kind: "water" } },
      { id: "wave", label: "海浪", action: "wave" },
      { id: "rain", label: "下雨", action: "rain" },
      { id: "sun", label: "太陽", action: "sun" },
    ],
  },
  { id: "mold", label: "模具", icon: "castle", tools: molds.filter((t) => t.id !== "flat") },
  {
    id: "toy",
    label: "裝飾",
    icon: "starfish",
    tools: [
      ...PLACEABLE_TOYS.map((t): SandTool => ({ id: t.kind, label: t.label, mode: { kind: "toy", toy: t.kind } })),
      { id: "crab", label: "螃蟹", mode: { kind: "crab" } },
    ],
  },
];
