import { GraphModel, GalaxySettings } from "../types";

/** mulberry32 seeded PRNG -> deterministic layouts. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedResult {
  /** xyz triples in graph.nodes order. */
  positions: Float32Array;
  /** top-level folder -> cluster center [x,y,z]. */
  centers: Map<string, [number, number, number]>;
}

/** Place folder cluster centers on a sphere via phyllotaxis (even spread). */
export function folderCenters(
  folders: string[],
  radius: number
): Map<string, [number, number, number]> {
  const centers = new Map<string, [number, number, number]>();
  const n = folders.length;
  const golden = Math.PI * (3 - Math.sqrt(5)); // golden angle
  folders.forEach((folder, i) => {
    if (n === 1) {
      centers.set(folder, [0, 0, 0]);
      return;
    }
    const y = 1 - (i / (n - 1)) * 2; // 1 .. -1
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * golden;
    centers.set(folder, [Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius]);
  });
  return centers;
}

/**
 * Deterministic spherical seed positions: connected notes scattered (gaussian)
 * around their folder center inside the inner cloud; orphans seeded on the
 * outer void shell. Same seed -> byte-identical positions.
 */
export function seedPositions(graph: GraphModel, s: GalaxySettings): SeedResult {
  const rng = mulberry32(s.layoutSeed);
  const folders = Array.from(new Set(graph.nodes.map((n) => n.folder))).sort();
  const centers = folderCenters(folders, s.innerCloudRadius * 0.6);

  // Box-Muller gaussian from the seeded uniform rng.
  const gauss = (sd: number): number => {
    const u1 = Math.max(1e-9, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * sd;
  };

  const positions = new Float32Array(graph.nodes.length * 3);
  graph.nodes.forEach((node, i) => {
    if (node.degree === 0) {
      // orphan: random direction on the outer void shell
      const u = rng() * 2 - 1;
      const phi = rng() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      const R = s.outerVoidRadius * (0.9 + rng() * 0.2);
      positions[i * 3] = Math.cos(phi) * r * R;
      positions[i * 3 + 1] = u * R;
      positions[i * 3 + 2] = Math.sin(phi) * r * R;
    } else {
      const c = centers.get(node.folder) ?? [0, 0, 0];
      const sd = s.innerCloudRadius * 0.18;
      positions[i * 3] = c[0] + gauss(sd);
      positions[i * 3 + 1] = c[1] + gauss(sd);
      positions[i * 3 + 2] = c[2] + gauss(sd);
    }
  });

  return { positions, centers };
}
