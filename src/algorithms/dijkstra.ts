import { Ctx, precheck } from './core';
import { hasNegativeWeight } from './graph';
import { MinHeap } from './heap';
import type { Graph, RunOptions, RunResult } from './types';

/** Dijkstra com heap binário e remoção preguiçosa. Exige pesos não negativos. */
export function dijkstra(graph: Graph, source: string, target: string, options: RunOptions = {}): RunResult {
  const early = precheck(graph, 'dijkstra', source, target);
  if (early) return early;
  const c = new Ctx(graph, 'dijkstra', source, target, options);
  c.start();
  if (hasNegativeWeight(graph)) {
    c.snap('abort');
    return c.finish({ found: false, guaranteesOptimal: false, error: 'negative-weight' });
  }
  const heap = new MinHeap<string>();
  c.dist.set(source, 0);
  c.prev.set(source, null);
  c.open.add(source);
  heap.push(0, source);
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
    const du = c.dist.get(u) ?? Infinity;
    for (const arc of c.adj.get(u) ?? []) {
      c.stats.edgesExamined++;
      if (c.visited.has(arc.to)) {
        c.snap('skip', { node: arc.to, edge: arc.edge, edgeFrom: u });
        continue;
      }
      const nd = du + arc.weight;
      const old = c.dist.get(arc.to);
      if (old === undefined || nd < old) {
        c.dist.set(arc.to, nd);
        c.prev.set(arc.to, arc);
        c.open.add(arc.to);
        heap.push(nd, arc.to);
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
    return c.finish({ found: false, guaranteesOptimal: true });
  }
  c.snap('found', { node: target });
  return c.finish({ found: true, path: r.path, cost: r.cost, hops: r.hops, guaranteesOptimal: true });
}
