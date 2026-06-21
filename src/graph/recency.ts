import { GraphModel } from "../types";

export interface RecencyDatum {
  /** absolute ms of last edit; drives the shader flare decay against uNow. */
  lastEditTime: number;
  /** deterministic twinkle phase offset in radians [0, 2π). */
  phase: number;
  /** deterministic twinkle frequency multiplier. */
  freq: number;
}

export interface RecencyResult {
  byNode: Map<string, RecencyDatum>;
  /** most recent edit across all nodes; used to decide if the cooling tick runs. */
  maxLastEdit: number;
}

/** cyrb53 string hash -> uint32-ish, seeded. Deterministic, no deps. */
function hash32(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h1 >>> 0) ^ (h2 >>> 0)) >>> 0; // keep unsigned (^ yields signed int32)
}

/**
 * Pure: per-node deterministic twinkle phase/freq (seeded by id) plus the last
 * edit time. Same id + seed -> identical output (unit-tested for determinism).
 */
export function buildRecency(graph: GraphModel, seed: number): RecencyResult {
  const byNode = new Map<string, RecencyDatum>();
  let maxLastEdit = 0;
  for (const node of graph.nodes) {
    const hp = hash32(node.id, seed);
    const hf = hash32(node.id, seed ^ 0x9e3779b9);
    const phase = (hp / 0x100000000) * Math.PI * 2; // [0, 2π)
    const freq = 0.6 + (hf / 0x100000000) * 1.0; // [0.6, 1.6)
    byNode.set(node.id, { lastEditTime: node.mtimeMs, phase, freq });
    if (node.mtimeMs > maxLastEdit) maxLastEdit = node.mtimeMs;
  }
  return { byNode, maxLastEdit };
}
