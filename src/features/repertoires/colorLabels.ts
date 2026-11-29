import type { RepertoireColor } from "../../domain/repertoire";

export const COLOR_LABELS: Record<RepertoireColor, string> = {
  white: "Blancs",
  black: "Noirs",
};

/** Display order: white first. */
export const COLORS: readonly RepertoireColor[] = ["white", "black"];
