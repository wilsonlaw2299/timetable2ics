import type { ClassColor } from "@/src/types";

export const CLASS_COLORS: ClassColor[] = [
  {
    id: "blue",
    name: "Blue",
    stroke: "#2563EB",
    fill: "#DBEAFE",
    strongFill: "#3B82F6",
    textColor: "#1E40AF",
  },
  {
    id: "orange",
    name: "Orange",
    stroke: "#D97706",
    fill: "#FEF3C7",
    strongFill: "#F59E0B",
    textColor: "#92400E",
  },
  {
    id: "purple",
    name: "Purple",
    stroke: "#7C3AED",
    fill: "#EDE9FE",
    strongFill: "#8B5CF6",
    textColor: "#4C1D95",
  },
  {
    id: "green",
    name: "Green",
    stroke: "#059669",
    fill: "#D1FAE5",
    strongFill: "#10B981",
    textColor: "#065F46",
  },
  {
    id: "pink",
    name: "Pink",
    stroke: "#DB2777",
    fill: "#FCE7F3",
    strongFill: "#EC4899",
    textColor: "#831843",
  },
  {
    id: "teal",
    name: "Teal",
    stroke: "#0D9488",
    fill: "#CCFBF1",
    strongFill: "#14B8A6",
    textColor: "#134E4A",
  },
  {
    id: "amber",
    name: "Amber",
    stroke: "#B45309",
    fill: "#FEF9C3",
    strongFill: "#EAB308",
    textColor: "#713F12",
  },
  {
    id: "cyan",
    name: "Cyan",
    stroke: "#0891B2",
    fill: "#CFFAFE",
    strongFill: "#06B6D4",
    textColor: "#164E63",
  },
];

export const DEFAULT_COLOR_ID = CLASS_COLORS[0].id;

export function getColor(id: string): ClassColor {
  return CLASS_COLORS.find((c) => c.id === id) ?? CLASS_COLORS[0];
}
