// Shared types across the pure data layer and the renderer.
// Nothing here imports obsidian or three, so every consumer stays testable.

/** A note, as a star. id is the vault-relative path (e.g. "folder/note.md"). */
export interface GraphNode {
  id: string;
  /** top-level folder, or "/" for vault root. drives color. */
  folder: string;
  /** distinct neighbours across in+out links. drives size. */
  degree: number;
  tags: string[];
  ctimeMs: number;
  mtimeMs: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
}

export interface GraphModel {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Thin, mockable view of the vault the adapter consumes (NOT the live App). */
export interface VaultFileInfo {
  path: string;
  ctimeMs: number;
  mtimeMs: number;
  tags: string[];
}

export interface VaultSnapshot {
  files: VaultFileInfo[];
  /** source path -> { target path -> link count } (Obsidian's resolvedLinks). */
  resolvedLinks: Record<string, Record<string, number>>;
}

export type SizeCurve = "linear" | "sqrt" | "log";
export type LivingMode = "off" | "focused";

export interface GalaxySettings {
  // layout
  linkDistance: number;
  chargeStrength: number;
  clusterStrength: number;
  radialStrength: number;
  innerCloudRadius: number;
  outerVoidRadius: number;
  layoutSeed: number;
  // free-flight camera
  flySpeed: number; // terminal fly speed factor (× distance-to-target)
  flyDamping: number; // momentum decay lambda (higher = snappier stop)
  // star sizing
  minStarSize: number;
  maxStarSize: number;
  sizeCurve: SizeCurve;
  // bloom
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  // living
  living: LivingMode;
  twinkleAmplitude: number; // 0..1 fraction
  recencyFlare: boolean;
  flareHalfLifeHours: number;
  // features
  blackHole: boolean;
  nebula: boolean;
  nebulaIntensity: number;
  showBackdrop: boolean;
  labelDegreeThreshold: number;
  rebuildDebounceMs: number;
  colorBy: "folder";
}

export const DEFAULT_SETTINGS: GalaxySettings = {
  linkDistance: 40,
  chargeStrength: -40,
  clusterStrength: 0.35,
  radialStrength: 0.04,
  innerCloudRadius: 220,
  outerVoidRadius: 420,
  layoutSeed: 1,
  flySpeed: 1.4,
  flyDamping: 4.5,
  minStarSize: 2.2,
  maxStarSize: 11,
  sizeCurve: "sqrt",
  bloomStrength: 1.0,
  bloomRadius: 0.55,
  bloomThreshold: 0.83,
  living: "off",
  twinkleAmplitude: 0.06,
  recencyFlare: true,
  flareHalfLifeHours: 24,
  blackHole: true,
  nebula: true,
  nebulaIntensity: 0.6,
  showBackdrop: true,
  labelDegreeThreshold: 6,
  rebuildDebounceMs: 300,
  colorBy: "folder",
};

/** Output of the layout engine: frozen final positions in nodeOrder. */
export interface LayoutResult {
  nodeOrder: string[];
  positions: Float32Array; // xyz triples, length = 3 * nodeOrder.length
}

export type RGB = [number, number, number];

export interface StarVisual {
  size: number;
  /** HDR brightness multiplier. >1.0 means it sits in the bloom set. */
  brightness: number;
  /** true when this star is intended to bloom (degree-based hub). */
  bloom: boolean;
}
