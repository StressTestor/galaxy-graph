import { GraphModel, LayoutResult, RGB } from "../types";
import { ColorResult } from "../graph/color";
import { StarVisual } from "../types";
import { RecencyResult } from "../graph/recency";
import { NebulaCluster } from "./nebula";

/** Flat, renderer-ready buffers + derived nebula clusters. Pure (no three). */
export interface RenderModel {
  nodeOrder: string[];
  index: Map<string, number>;
  positions: Float32Array;
  colors: Float32Array; // 3 per node
  sizes: Float32Array;
  brightness: Float32Array;
  phase: Float32Array;
  freq: Float32Array;
  lastEdit: Float32Array;
  ids: Float32Array;
  degrees: Float32Array;
  hubs: string[]; // ids above the label degree threshold
  nebula: NebulaCluster[];
  maxIncident: number;
}

export function assembleRenderModel(
  graph: GraphModel,
  layout: LayoutResult,
  colors: ColorResult,
  sizes: Map<string, StarVisual>,
  recency: RecencyResult,
  labelDegreeThreshold: number
): RenderModel {
  const n = graph.nodes.length;
  const index = new Map<string, number>();
  layout.nodeOrder.forEach((id, i) => index.set(id, i));

  const colorsArr = new Float32Array(n * 3);
  const sizesArr = new Float32Array(n);
  const brightArr = new Float32Array(n);
  const phaseArr = new Float32Array(n);
  const freqArr = new Float32Array(n);
  const lastEditArr = new Float32Array(n);
  const idsArr = new Float32Array(n);
  const degreesArr = new Float32Array(n);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const hubs: string[] = [];

  layout.nodeOrder.forEach((id, i) => {
    const c = colors.byNode.get(id) ?? ([1, 1, 1] as RGB);
    colorsArr[i * 3] = c[0];
    colorsArr[i * 3 + 1] = c[1];
    colorsArr[i * 3 + 2] = c[2];
    const v = sizes.get(id);
    sizesArr[i] = v?.size ?? 2;
    brightArr[i] = v?.brightness ?? 0.5;
    const r = recency.byNode.get(id);
    phaseArr[i] = r?.phase ?? 0;
    freqArr[i] = r?.freq ?? 1;
    lastEditArr[i] = r?.lastEditTime ?? 0;
    idsArr[i] = i;
    const node = byId.get(id);
    degreesArr[i] = node?.degree ?? 0;
    if ((node?.degree ?? 0) >= labelDegreeThreshold) hubs.push(id);
  });

  // nebula clusters: centroid + spread per top-level folder
  const byFolder = new Map<string, number[]>();
  for (const node of graph.nodes) {
    if (!byFolder.has(node.folder)) byFolder.set(node.folder, []);
    byFolder.get(node.folder)!.push(index.get(node.id)!);
  }
  const nebula: NebulaCluster[] = [];
  for (const [folder, idxs] of byFolder) {
    if (idxs.length < 2) continue; // single-note folders get no haze
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const i of idxs) {
      cx += layout.positions[i * 3];
      cy += layout.positions[i * 3 + 1];
      cz += layout.positions[i * 3 + 2];
    }
    cx /= idxs.length;
    cy /= idxs.length;
    cz /= idxs.length;
    let varSum = 0;
    for (const i of idxs) {
      const dx = layout.positions[i * 3] - cx;
      const dy = layout.positions[i * 3 + 1] - cy;
      const dz = layout.positions[i * 3 + 2] - cz;
      varSum += dx * dx + dy * dy + dz * dz;
    }
    const radius = Math.sqrt(varSum / idxs.length) * 1.6;
    const firstId = layout.nodeOrder[idxs[0]];
    const color = colors.byNode.get(firstId) ?? ([0.5, 0.5, 0.6] as RGB);
    nebula.push({ center: [cx, cy, cz], radius, color });
  }

  // max incident edges for any node (links buffer capacity)
  const incident = new Map<string, number>();
  for (const e of graph.edges) {
    incident.set(e.source, (incident.get(e.source) ?? 0) + 1);
    incident.set(e.target, (incident.get(e.target) ?? 0) + 1);
  }
  let maxIncident = 1;
  for (const v of incident.values()) maxIncident = Math.max(maxIncident, v);

  return {
    nodeOrder: layout.nodeOrder,
    index,
    positions: layout.positions,
    colors: colorsArr,
    sizes: sizesArr,
    brightness: brightArr,
    phase: phaseArr,
    freq: freqArr,
    lastEdit: lastEditArr,
    ids: idsArr,
    degrees: degreesArr,
    hubs,
    nebula,
    maxIncident,
  };
}
