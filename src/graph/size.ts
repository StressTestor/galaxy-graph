import { GraphModel, GalaxySettings, StarVisual } from "../types";

/**
 * Map degree -> star radius + HDR brightness, enforcing the bloom-threshold
 * invariant so twinkle never strobes:
 *   - non-hub (dim) stars stay strictly BELOW the bloom threshold even at the
 *     twinkle peak: brightness * (1 + amp) < threshold
 *   - hub (bloom) stars stay strictly ABOVE threshold + margin even at the
 *     twinkle trough: brightness * (1 - amp) > threshold + margin
 * which leaves a forbidden brightness band that no star may land in.
 */
export function buildSizes(graph: GraphModel, s: GalaxySettings): Map<string, StarVisual> {
  const maxDegree = Math.max(1, ...graph.nodes.map((n) => n.degree));
  const amp = Math.min(0.4, Math.max(0, s.twinkleAmplitude));
  const threshold = s.bloomThreshold;
  const margin = 0.15;

  const dimCeil = (threshold / (1 + amp)) * 0.92; // dim stars never reach threshold
  const hubFloor = (threshold + margin) / (1 - amp); // hubs never drop below threshold
  const hubCutoff = 0.55; // curved-degree above this => hub

  const curve = (degree: number): number => {
    const norm = degree / maxDegree;
    switch (s.sizeCurve) {
      case "linear":
        return norm;
      case "log":
        return Math.log1p(degree) / Math.log1p(maxDegree);
      case "sqrt":
      default:
        return Math.sqrt(norm);
    }
  };

  const out = new Map<string, StarVisual>();
  for (const node of graph.nodes) {
    const c = curve(node.degree);
    const size = s.minStarSize + c * (s.maxStarSize - s.minStarSize);
    const isHub = c >= hubCutoff;

    let brightness: number;
    if (isHub) {
      const t = (c - hubCutoff) / (1 - hubCutoff || 1);
      brightness = hubFloor + t * Math.max(0.4, 2.2 - hubFloor);
    } else {
      const t = c / (hubCutoff || 1);
      brightness = 0.4 + t * (dimCeil - 0.4);
    }
    out.set(node.id, { size, brightness, bloom: isHub });
  }
  return out;
}

/** Exposed for tests: the forbidden brightness band for the given settings. */
export function bloomBand(s: GalaxySettings): { dimCeil: number; hubFloor: number } {
  const amp = Math.min(0.4, Math.max(0, s.twinkleAmplitude));
  const margin = 0.15;
  return {
    dimCeil: (s.bloomThreshold / (1 + amp)) * 0.92,
    hubFloor: (s.bloomThreshold + margin) / (1 - amp),
  };
}
