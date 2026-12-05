import { Ctx, precheck } from './core';
import type { Arc, Graph, RunOptions, RunResult } from './types';

/**
 * Bellman-Ford: aceita pesos negativos e detecta ciclos negativos alcançáveis a partir da origem.
 * Em grafo não direcionado, uma aresta negativa já forma um ciclo negativo (ida e volta).
 */
export function bellmanFord(graph: Graph, source: string, target: string, options: RunOptions = {}): RunResult {
  const early = precheck(graph, 'bellman-ford', source, target);
  if (early) return early;
  const c = new Ctx(graph, 'bellman-ford', source, target, options);
  c.start();
  const arcs: Arc[] = [];
  for (const list of c.adj.values()) arcs.push(...list);
  const n = graph.nodes.length;
  c.dist.set(source, 0);
  c.prev.set(source, null);
  c.noteFrontier(1);
  c.snap('init', { node: source });
  let lastRelaxed: string | null = null;
  let converged = false;
  for (let pass = 1; pass <= n; pass++) {
    let changed = false;
    c.snap('pass', { pass });
    for (const arc of arcs) {
      const du = c.dist.get(arc.from);
      if (du === undefined) continue;
      c.stats.edgesExamined++;
      const nd = du + arc.weight;
      const old = c.dist.get(arc.to);
      if (old === undefined || nd < old) {
        c.dist.set(arc.to, nd);
        c.prev.set(arc.to, arc);
        c.stats.relaxations++;
        changed = true;
        lastRelaxed = arc.to;
        c.visited.add(arc.to);
        c.snap('relax', { node: arc.to, edge: arc.edge, edgeFrom: arc.from, pass });
      } else {
        c.snap('skip', { node: arc.to, edge: arc.edge, edgeFrom: arc.from, pass });
      }
    }
    c.stats.expanded = pass;
    if (!changed) {
      converged = true;
      break;
    }
  }
  if (!converged && lastRelaxed !== null) {
    // Houve relaxamento na passagem de número n: existe ciclo negativo alcançável.
    let x: string = lastRelaxed;
    for (let i = 0; i < n; i++) x = c.prev.get(x)?.from ?? x;
    const cycle: string[] = [x];
    let y = c.prev.get(x)?.from ?? x;
    let guard = n + 1;
    while (y !== x && guard-- > 0) {
      cycle.push(y);
      y = c.prev.get(y)?.from ?? y;
    }
    cycle.reverse();
    // Vértices afetados: alcançáveis a partir do ciclo, com distância indefinida (-infinito).
    const affected = new Set<string>(cycle);
    const queue = [...cycle];
    while (queue.length > 0) {
      const u = queue.pop() as string;
      for (const arc of c.adj.get(u) ?? []) {
        if (!affected.has(arc.to)) {
          affected.add(arc.to);
          queue.push(arc.to);
        }
      }
    }
    c.snap('negative-cycle', { node: cycle[0] });
    if (affected.has(target)) {
      return c.finish({ found: false, guaranteesOptimal: false, negativeCycle: true, cycle });
    }
    // O destino não é alcançável a partir do ciclo: sua distância continua bem definida.
    const r = reachableClean(c);
    return c.finish({
      found: r !== null,
      path: r?.path ?? [],
      cost: r?.cost ?? null,
      hops: r?.hops ?? null,
      guaranteesOptimal: r !== null,
      negativeCycle: true,
      cycle,
    });
  }
  const r = c.dist.has(target) ? c.reconstruct() : null;
  if (!r) {
    c.snap('unreachable');
    return c.finish({ found: false, guaranteesOptimal: true });
  }
  c.snap('found', { node: target });
  return c.finish({ found: true, path: r.path, cost: r.cost, hops: r.hops, guaranteesOptimal: true });
}

function reachableClean(c: Ctx): { path: string[]; cost: number; hops: number } | null {
  return c.dist.has(c.target) ? c.reconstruct() : null;
}
