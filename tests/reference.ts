import { buildAdjacency } from '../src/algorithms/graph';
import type { Graph, RunResult } from '../src/algorithms/types';

/** Floyd-Warshall: referência independente de todos os pares, O(V^3). Detecta ciclo negativo pela diagonal. */
export function floydWarshall(graph: Graph): { dist: number[][]; index: Map<string, number>; negativeCycle: boolean } {
  const n = graph.nodes.length;
  const index = new Map(graph.nodes.map((v, i) => [v.id, i]));
  const dist = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
  for (const e of graph.edges) {
    const a = index.get(e.from) as number;
    const b = index.get(e.to) as number;
    dist[a][b] = Math.min(dist[a][b], e.weight);
    if (!graph.directed) dist[b][a] = Math.min(dist[b][a], e.weight);
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (dist[i][k] + dist[k][j] < dist[i][j]) dist[i][j] = dist[i][k] + dist[k][j];
  let negativeCycle = false;
  for (let i = 0; i < n; i++) if (dist[i][i] < 0) negativeCycle = true;
  return { dist, index, negativeCycle };
}

/** Enumera todos os caminhos simples e devolve o menor custo e o menor número de arestas. Só para grafos pequenos. */
export function bruteForce(graph: Graph, source: string, target: string): { cost: number; hops: number } | null {
  const adj = buildAdjacency(graph);
  let best: { cost: number; hops: number } | null = null;
  let minHops = Infinity;
  const seen = new Set<string>([source]);
  const walk = (u: string, cost: number, hops: number): void => {
    if (u === target) {
      if (!best || cost < best.cost) best = { cost, hops: best?.hops ?? hops };
      minHops = Math.min(minHops, hops);
      return;
    }
    for (const arc of adj.get(u) ?? []) {
      if (seen.has(arc.to)) continue;
      seen.add(arc.to);
      walk(arc.to, cost + arc.weight, hops + 1);
      seen.delete(arc.to);
    }
  };
  walk(source, 0, 0);
  const result = best as { cost: number; hops: number } | null;
  return result ? { cost: result.cost, hops: minHops } : null;
}

/** Confere que o caminho do resultado existe no grafo e que o custo informado bate com a soma das arestas. */
export function assertValidPath(graph: Graph, r: RunResult): string | null {
  if (!r.found) return null;
  if (r.path[0] !== r.source || r.path[r.path.length - 1] !== r.target) return 'extremos do caminho incorretos';
  if (new Set(r.path).size !== r.path.length) return 'o caminho repete vértices';
  const adj = buildAdjacency(graph);
  let total = 0;
  for (let i = 0; i + 1 < r.path.length; i++) {
    const options = (adj.get(r.path[i]) ?? []).filter((a) => a.to === r.path[i + 1]);
    if (options.length === 0) return `não há aresta ${r.path[i]} -> ${r.path[i + 1]}`;
    total += Math.min(...options.map((o) => o.weight));
  }
  if (r.cost === null) return 'custo ausente';
  if (r.cost < total - 1e-9) return 'custo menor que a soma das melhores arestas';
  if (r.hops !== r.path.length - 1) return 'número de arestas inconsistente';
  return null;
}
