import { Ctx, precheck } from './core';
import { hasNegativeWeight } from './graph';
import { MinHeap } from './heap';
import type { Graph, RunOptions, RunResult } from './types';

/**
 * Fator de escala da heurística euclidiana: o menor valor de peso / comprimento no plano entre as arestas.
 * Com esse fator, h(v) = escala * distância(v, destino) nunca superestima o custo restante
 * (admissível) e respeita a desigualdade triangular (consistente) para pesos não negativos.
 */
export function heuristicScale(graph: Graph): number {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  let scale = Infinity;
  for (const e of graph.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    const len = Math.hypot(a.x - b.x, a.y - b.y);
    if (len > 0) scale = Math.min(scale, e.weight / len);
  }
  return Number.isFinite(scale) ? Math.max(0, scale) : 0;
}

/** A* com heurística euclidiana escalada. Com heurística 'none' equivale ao Dijkstra. */
export function astar(graph: Graph, source: string, target: string, options: RunOptions = {}): RunResult {
  const early = precheck(graph, 'astar', source, target);
  if (early) return early;
  const c = new Ctx(graph, 'astar', source, target, options);
  c.start();
  if (hasNegativeWeight(graph)) {
    c.snap('abort');
    return c.finish({ found: false, guaranteesOptimal: false, error: 'negative-weight' });
  }
  const useH = (options.heuristic ?? 'euclidean') === 'euclidean';
  const scale = useH ? heuristicScale(graph) : 0;
  const pos = new Map(graph.nodes.map((n) => [n.id, n]));
  const t = pos.get(target);
  const h = (id: string): number => {
    const n = pos.get(id);
    if (!n || !t || scale === 0) return 0;
    return scale * Math.hypot(n.x - t.x, n.y - t.y);
  };
  const heap = new MinHeap<string>();
  c.dist.set(source, 0);
  c.prev.set(source, null);
  c.open.add(source);
  heap.push(h(source), source);
  c.noteFrontier(1);
  c.snap('init', { node: source });
  while (heap.size > 0) {
    const top = heap.pop();
    if (!top) break;
    const u = top.value;
    if (c.visited.has(u)) continue;
    c.open.delete(u);
    c.visited.add(u);
    c.stats.expanded++;
    c.snap('visit', { node: u });
    if (u === target) break;
    const gu = c.dist.get(u) ?? Infinity;
    for (const arc of c.adj.get(u) ?? []) {
      c.stats.edgesExamined++;
      const ng = gu + arc.weight;
      const old = c.dist.get(arc.to);
      if (old === undefined || ng < old) {
        // Com heurística consistente um vértice fechado nunca melhora; a reabertura cobre pesos em ponto flutuante.
        if (c.visited.has(arc.to)) c.visited.delete(arc.to);
        c.dist.set(arc.to, ng);
        c.prev.set(arc.to, arc);
        c.open.add(arc.to);
        heap.push(ng + h(arc.to), arc.to);
        c.stats.relaxations++;
        c.noteFrontier(heap.size);
        c.snap('relax', { node: arc.to, edge: arc.edge, edgeFrom: u });
      } else {
        c.snap('skip', { node: arc.to, edge: arc.edge, edgeFrom: u });
      }
    }
  }
  const r = c.visited.has(target) ? c.reconstruct() : null;
  if (!r) {
    c.snap('unreachable');
    return c.finish({ found: false, guaranteesOptimal: true, heuristicScale: scale });
  }
  c.snap('found', { node: target });
  return c.finish({ found: true, path: r.path, cost: r.cost, hops: r.hops, guaranteesOptimal: true, heuristicScale: scale });
}
