import type { Arc, Graph, GEdge } from './types';

export function buildAdjacency(graph: Graph): Map<string, Arc[]> {
  const adj = new Map<string, Arc[]>();
  for (const n of graph.nodes) adj.set(n.id, []);
  for (const e of graph.edges) {
    adj.get(e.from)?.push({ edge: e.id, from: e.from, to: e.to, weight: e.weight });
    if (!graph.directed && e.from !== e.to) {
      adj.get(e.to)?.push({ edge: e.id, from: e.to, to: e.from, weight: e.weight });
    }
  }
  return adj;
}

export function hasNode(graph: Graph, id: string): boolean {
  return graph.nodes.some((n) => n.id === id);
}

export function hasNegativeWeight(graph: Graph): boolean {
  return graph.edges.some((e) => e.weight < 0);
}

/** Soma os pesos ao longo de um caminho, escolhendo a aresta mais leve entre vértices consecutivos. */
export function pathCost(graph: Graph, path: string[]): number | null {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const w = bestEdgeWeight(graph, path[i], path[i + 1]);
    if (w === null) return null;
    total += w;
  }
  return total;
}

export function bestEdgeWeight(graph: Graph, a: string, b: string): number | null {
  let best: number | null = null;
  for (const e of graph.edges) {
    const forward = e.from === a && e.to === b;
    const backward = !graph.directed && e.from === b && e.to === a;
    if ((forward || backward) && (best === null || e.weight < best)) best = e.weight;
  }
  return best;
}

export function edgeBetween(graph: Graph, a: string, b: string): GEdge | undefined {
  let best: GEdge | undefined;
  for (const e of graph.edges) {
    const forward = e.from === a && e.to === b;
    const backward = !graph.directed && e.from === b && e.to === a;
    if ((forward || backward) && (!best || e.weight < best.weight)) best = e;
  }
  return best;
}
