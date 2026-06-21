import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceX,
  forceY,
  forceZ,
  forceRadial,
} from "d3-force-3d";
import { GraphModel, GalaxySettings, LayoutResult } from "../types";
import { seedPositions } from "./seed";

interface SimNode {
  id: string;
  idx: number;
  degree: number;
  folder: string;
  x: number;
  y: number;
  z: number;
}

/** number of ticks to drive alpha from 1 to alphaMin given a decay. */
export function tickCount(alphaMin = 0.001, alphaDecay = 0.0228): number {
  return Math.ceil(Math.log(alphaMin) / Math.log(1 - alphaDecay));
}

/**
 * Main-thread, settle-then-freeze 3D force layout. Pure given (graph, settings):
 * deterministic seed -> deterministic forces -> frozen final positions.
 * Spherical (no z-flatten); folders cluster via per-node forceX/Y/Z toward
 * their center; orphans are bounded on the outer void shell via forceRadial.
 */
export function computeLayout(graph: GraphModel, s: GalaxySettings): LayoutResult {
  const { positions: seed, centers } = seedPositions(graph, s);

  const nodes: SimNode[] = graph.nodes.map((n, i) => ({
    id: n.id,
    idx: i,
    degree: n.degree,
    folder: n.folder,
    x: seed[i * 3],
    y: seed[i * 3 + 1],
    z: seed[i * 3 + 2],
  }));

  const links = graph.edges.map((e) => ({ source: e.source, target: e.target }));

  const cx = (d: SimNode) => (centers.get(d.folder) ?? [0, 0, 0])[0];
  const cy = (d: SimNode) => (centers.get(d.folder) ?? [0, 0, 0])[1];
  const cz = (d: SimNode) => (centers.get(d.folder) ?? [0, 0, 0])[2];
  const targetRadius = (d: SimNode) => (d.degree === 0 ? s.outerVoidRadius : s.innerCloudRadius);

  const sim = forceSimulation(nodes, 3)
    .force(
      "link",
      forceLink(links)
        .id((d: SimNode) => d.id)
        .distance(s.linkDistance)
    )
    .force(
      "charge",
      forceManyBody()
        .strength((d: SimNode) => s.chargeStrength - 6 * d.degree)
        .distanceMax(300)
        .theta(0.9)
    )
    .force("center", forceCenter(0, 0, 0))
    .force("clusterX", forceX(cx).strength(s.clusterStrength))
    .force("clusterY", forceY(cy).strength(s.clusterStrength))
    .force("clusterZ", forceZ(cz).strength(s.clusterStrength))
    .force("radial", forceRadial(targetRadius, 0, 0, 0).strength(s.radialStrength));

  // settle-then-freeze: drive ticks manually, never leave a live timer running.
  sim.stop();
  const ticks = tickCount();
  for (let i = 0; i < ticks; i++) sim.tick();
  sim.stop();

  const positions = new Float32Array(nodes.length * 3);
  for (const n of nodes) {
    positions[n.idx * 3] = n.x;
    positions[n.idx * 3 + 1] = n.y;
    positions[n.idx * 3 + 2] = n.z;
  }

  return { nodeOrder: graph.nodes.map((n) => n.id), positions };
}
