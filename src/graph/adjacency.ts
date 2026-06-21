import { GraphModel } from "../types";

export interface Adjacency {
  /** node id -> indices into graph.edges incident to it */
  incident: Map<string, number[]>;
  /** node id -> neighbour node ids */
  neighbors: Map<string, string[]>;
}

/** Build incident-edge + neighbour indices once so hover lights up in O(degree). */
export function buildAdjacency(graph: GraphModel): Adjacency {
  const incident = new Map<string, number[]>();
  const neighbors = new Map<string, Set<string>>();
  for (const node of graph.nodes) {
    incident.set(node.id, []);
    neighbors.set(node.id, new Set());
  }
  graph.edges.forEach((edge, i) => {
    incident.get(edge.source)?.push(i);
    incident.get(edge.target)?.push(i);
    neighbors.get(edge.source)?.add(edge.target);
    neighbors.get(edge.target)?.add(edge.source);
  });
  const neighborsArr = new Map<string, string[]>();
  for (const [id, set] of neighbors) neighborsArr.set(id, Array.from(set));
  return { incident, neighbors: neighborsArr };
}
