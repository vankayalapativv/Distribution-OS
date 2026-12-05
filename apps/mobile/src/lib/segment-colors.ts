/**
 * Single source of truth for the per-segment swatch colours, shared by every
 * surface that paints oil segments: the SA "Sales by segment" card (stacked bar
 * + breakdown dots) and the SE "My performance" per-segment list.
 *
 * Must cover ALL segments in `SEGMENTS` / `OIL_SEGMENTS` (the canonical six plus
 * Coolant & Grease) — a missing entry renders a colourless dot / an empty bar
 * slice (the Coolant & Grease bug). `segmentColor()` falls back to a neutral
 * slate so an unknown/new segment is still visible rather than invisible.
 */
export const SEGMENT_COLOR: Record<string, string> = {
  Car: "#2563eb", // blue
  "2W": "#0d9488", // teal
  "3W": "#7c3aed", // violet
  Commercial: "#d97706", // amber
  Agri: "#16a34a", // green
  "Gear Oil": "#e11d48", // rose
  Coolant: "#06b6d4", // cyan
  Grease: "#78716c", // warm grey
};

/** Neutral swatch for any segment missing from {@link SEGMENT_COLOR}. */
export const SEGMENT_COLOR_FALLBACK = "#94a3b8"; // slate-400

/** A segment's swatch colour; never undefined (falls back to neutral slate). */
export function segmentColor(segment: string): string {
  return SEGMENT_COLOR[segment] ?? SEGMENT_COLOR_FALLBACK;
}
