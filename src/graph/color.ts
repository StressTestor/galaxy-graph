import { GraphModel, RGB } from "../types";

/**
 * Hybrid spectral palette: a hand-vendored set of mid/high-luminance,
 * star-temperature-biased hues (blue-white -> gold -> orange -> red, plus a
 * few distinct accents). Dark colors are avoided because additive blending
 * eats them. Beyond the vendored set we fall back to evenly spaced HSL so many
 * folders stay tellable apart. MIT-clean (hand-authored, not lifted).
 */
const PALETTE_HEX = [
  "#9fa8ff", // blue-white (nudged violet to survive AgX's blue->cyan rotation)
  "#ffd27a", // gold
  "#ff9d6b", // orange
  "#ff7a8a", // red-pink
  "#b69dff", // violet
  "#7ad6c0", // teal
  "#c9e08a", // yellow-green
  "#f0a6e0", // magenta
  "#aabfff", // sky (violet pre-grade)
  "#ffc04d", // amber
  "#8fe0a0", // green
  "#ffa0a0", // salmon
];

const PALETTE: RGB[] = PALETTE_HEX.map(hexToRgb);

function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

/** Pure HSL->RGB (h,s,l in 0..1) so this module needs neither three nor a DOM. */
export function hslToRgb(h: number, s: number, l: number): RGB {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)];
}

export interface ColorResult {
  byNode: Map<string, RGB>;
  legend: { folder: string; color: RGB }[];
}

/** Assign each top-level folder a distinct color, deterministically. */
export function buildColors(graph: GraphModel): ColorResult {
  const folders = Array.from(new Set(graph.nodes.map((n) => n.folder))).sort();

  const folderColor = new Map<string, RGB>();
  const n = folders.length;
  folders.forEach((folder, i) => {
    if (i < PALETTE.length && n <= PALETTE.length) {
      folderColor.set(folder, PALETTE[i]);
    } else {
      // evenly spaced hues, mid luminance so additive blending keeps them bright
      folderColor.set(folder, hslToRgb(i / Math.max(1, n), 0.62, 0.62));
    }
  });

  const byNode = new Map<string, RGB>();
  for (const node of graph.nodes) {
    byNode.set(node.id, folderColor.get(node.folder) ?? [1, 1, 1]);
  }

  const legend = folders.map((folder) => ({
    folder,
    color: folderColor.get(folder) as RGB,
  }));

  return { byNode, legend };
}
