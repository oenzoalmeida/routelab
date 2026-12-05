import { Ctx, precheck } from './core';
import type { Graph, RunOptions, RunResult } from './types';

/** Busca em profundidade iterativa. Encontra um caminho, sem garantia de ser curto ou barato. */
export function dfs(graph: Graph, source: string, target: string, options: RunOptions = {}): RunResult {
  const early = precheck(graph, 'dfs', source, target);
  if (early) return early;
  const c = new Ctx(graph, 'dfs', source, target, options);
  c.start();
  const stack: { node: string; next: number }[] = [{ node: source, next: 0 }];
  c.prev.set(source, null);
  c.dist.set(source, 0);
  c.open.add(source);
  c.noteFrontier(1);
  c.snap('init', { node: source });
  c.visited.add(source);
  c.open.delete(source);
  c.stats.expanded++;
  c.snap('visit', { node: source });
  let reached = source === target;
  while (stack.length > 0 && !reached) {
    const top = stack[stack.length - 1];
    const arcs = c.adj.get(top.node) ?? [];
    if (top.next >= arcs.length) {
      stack.pop();
      continue;
    }
    const arc = arcs[top.next++];
    c.stats.edgesExamined++;
    if (c.prev.has(arc.to)) {
      c.snap('skip', { node: arc.to, edge: arc.edge, edgeFrom: top.node });
      continue;
    }
    c.prev.set(arc.to, arc);
    c.dist.set(arc.to, (c.dist.get(top.node) ?? 0) + 1);
    c.visited.add(arc.to);
    c.stats.expanded++;
    stack.push({ node: arc.to, next: 0 });
    c.noteFrontier(stack.length);
    c.snap('visit', { node: arc.to, edge: arc.edge, edgeFrom: top.node });
    if (arc.to === target) reached = true;
  }
  const r = c.reconstruct();
  if (!r || !reached) {
    c.snap('unreachable');
    return c.finish({ found: false, guaranteesOptimal: true });
  }
  c.snap('found', { node: target });
  return c.finish({ found: true, path: r.path, cost: r.cost, hops: r.hops, guaranteesOptimal: false });
}
