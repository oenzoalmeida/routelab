import { Ctx, precheck } from './core';
import type { Graph, RunOptions, RunResult } from './types';

/** Busca em largura: minimiza o número de arestas, ignorando os pesos. */
export function bfs(graph: Graph, source: string, target: string, options: RunOptions = {}): RunResult {
  const early = precheck(graph, 'bfs', source, target);
  if (early) return early;
  const c = new Ctx(graph, 'bfs', source, target, options);
  c.start();
  const queue: string[] = [source];
  let head = 0;
  c.prev.set(source, null);
  c.dist.set(source, 0);
  c.open.add(source);
  c.noteFrontier(1);
  c.snap('init', { node: source });
  let reached = source === target;
  while (head < queue.length && !reached) {
    const u = queue[head++];
    c.open.delete(u);
    c.visited.add(u);
    c.stats.expanded++;
    c.snap('visit', { node: u });
    for (const arc of c.adj.get(u) ?? []) {
      c.stats.edgesExamined++;
      if (c.prev.has(arc.to)) {
        c.snap('skip', { node: arc.to, edge: arc.edge, edgeFrom: u });
        continue;
      }
      c.prev.set(arc.to, arc);
      c.dist.set(arc.to, (c.dist.get(u) ?? 0) + 1);
      c.open.add(arc.to);
      queue.push(arc.to);
      c.noteFrontier(queue.length - head);
      c.snap('discover', { node: arc.to, edge: arc.edge, edgeFrom: u });
      if (arc.to === target) {
        reached = true;
        break;
      }
    }
  }
  const r = c.reconstruct();
  if (!r || !reached) {
    c.snap('unreachable');
    return c.finish({ found: false, guaranteesOptimal: true });
  }
  c.snap('found', { node: target });
  // BFS é ótimo em número de arestas, não em peso.
  return c.finish({ found: true, path: r.path, cost: r.cost, hops: r.hops, guaranteesOptimal: false });
}
