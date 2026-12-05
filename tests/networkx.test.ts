import { describe, expect, it } from 'vitest';
import fixtures from './fixtures/networkx-reference.json';
import { bellmanFord, bfs, dfs, dijkstra, astar } from '../src/algorithms';
import type { Graph } from '../src/algorithms';
import { assertValidPath } from './reference';

interface Ref {
  source: string;
  hops: Record<string, number>;
  dist: Record<string, number>;
  negativeCycle: boolean;
  cycleAffected: string[];
}
interface Case {
  seed: number;
  directed: boolean;
  nodes: string[];
  edges: { id: string; from: string; to: string; weight: number }[];
  reference: Ref;
}

const cases = (fixtures as unknown as { cases: Case[] }).cases;

function toGraph(c: Case): Graph {
  return {
    directed: c.directed,
    metric: 'distance',
    nodes: c.nodes.map((id, i) => ({ id, label: id, x: (i * 37) % 900, y: (i * 61) % 600 })),
    edges: c.edges,
  };
}

describe(`referência independente (NetworkX), ${cases.length} grafos`, () => {
  it('BFS: existência e número mínimo de arestas coincidem com a referência', () => {
    for (const c of cases) {
      const g = toGraph(c);
      for (const t of c.nodes) {
        const r = bfs(g, c.reference.source, t);
        const want = c.reference.hops[t];
        expect(r.found, `seed ${c.seed} alvo ${t}`).toBe(want !== undefined);
        if (want !== undefined) {
          expect(r.hops, `seed ${c.seed} alvo ${t}`).toBe(want);
          expect(assertValidPath(g, r)).toBeNull();
        }
      }
    }
  });

  it('DFS: encontra caminho válido exatamente quando o destino é alcançável', () => {
    for (const c of cases) {
      const g = toGraph(c);
      for (const t of c.nodes) {
        const r = dfs(g, c.reference.source, t);
        expect(r.found, `seed ${c.seed} alvo ${t}`).toBe(c.reference.hops[t] !== undefined);
        expect(assertValidPath(g, r)).toBeNull();
        if (r.found) expect(r.guaranteesOptimal).toBe(false);
      }
    }
  });

  it('Dijkstra e A*: custo mínimo igual ao da referência em grafos sem pesos negativos', () => {
    let checked = 0;
    for (const c of cases) {
      if (c.edges.some((e) => e.weight < 0)) continue;
      const g = toGraph(c);
      for (const t of c.nodes) {
        for (const run of [dijkstra, astar]) {
          const r = run(g, c.reference.source, t);
          const want = c.reference.dist[t];
          expect(r.found, `seed ${c.seed} alvo ${t}`).toBe(want !== undefined);
          if (want !== undefined) {
            expect(r.cost).toBeCloseTo(want, 9);
            expect(assertValidPath(g, r)).toBeNull();
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('Dijkstra e A* recusam grafos com peso negativo', () => {
    const c = cases.find((x) => x.edges.some((e) => e.weight < 0)) as Case;
    const g = toGraph(c);
    for (const run of [dijkstra, astar]) {
      const r = run(g, c.reference.source, c.nodes[1]);
      expect(r.error).toBe('negative-weight');
      expect(r.found).toBe(false);
    }
  });

  it('Bellman-Ford: distâncias e ciclos negativos coincidem com a referência', () => {
    let withCycle = 0;
    let negativeNoCycle = 0;
    for (const c of cases) {
      const g = toGraph(c);
      const affected = new Set(c.reference.cycleAffected);
      for (const t of c.nodes) {
        const r = bellmanFord(g, c.reference.source, t);
        expect(r.negativeCycle, `seed ${c.seed}`).toBe(c.reference.negativeCycle);
        if (c.reference.negativeCycle && affected.has(t)) {
          expect(r.found).toBe(false);
          expect(r.cycle.length).toBeGreaterThan(0);
          continue;
        }
        const want = c.reference.dist[t];
        expect(r.found, `seed ${c.seed} alvo ${t}`).toBe(want !== undefined);
        if (want !== undefined) {
          expect(r.cost).toBeCloseTo(want, 9);
          expect(assertValidPath(g, r)).toBeNull();
        }
      }
      if (c.reference.negativeCycle) withCycle++;
      else if (c.edges.some((e) => e.weight < 0)) negativeNoCycle++;
    }
    expect(withCycle).toBeGreaterThan(3);
    expect(negativeNoCycle).toBeGreaterThan(3);
  });
});
