import { describe, expect, it } from 'vitest';
import { ALGORITHMS, astar, bellmanFord, bfs, dijkstra } from '../src/algorithms';
import { randomGraph, rng } from '../src/algorithms/generators';
import { assertValidPath, bruteForce, floydWarshall } from './reference';

describe('grafos aleatórios contra Floyd-Warshall e enumeração exaustiva', () => {
  it('Dijkstra, A* e Bellman-Ford concordam com Floyd-Warshall em 300 grafos de pesos reais', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const r = rng(seed * 7);
      const n = 2 + Math.floor(r() * 14);
      const m = Math.floor(r() * n * 3);
      const g = randomGraph({ nodes: n, edges: m, directed: r() < 0.5, integer: false, minWeight: 0.5, maxWeight: 30, seed });
      const fw = floydWarshall(g);
      const s = g.nodes[0].id;
      for (const t of g.nodes) {
        const want = fw.dist[0][fw.index.get(t.id) as number];
        for (const run of [dijkstra, astar, bellmanFord]) {
          const res = run(g, s, t.id);
          expect(res.found, `seed ${seed} ${res.algorithm}`).toBe(Number.isFinite(want));
          if (res.found) {
            expect(res.cost as number).toBeCloseTo(want, 8);
            expect(assertValidPath(g, res)).toBeNull();
          }
        }
      }
    }
  });

  it('com pesos negativos sem ciclo, Bellman-Ford concorda com Floyd-Warshall', () => {
    let usable = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const g = randomGraph({ nodes: 7, edges: 14, directed: true, minWeight: -4, maxWeight: 15, seed: seed + 5000 });
      const fw = floydWarshall(g);
      if (fw.negativeCycle) continue;
      usable++;
      const s = g.nodes[0].id;
      for (const t of g.nodes) {
        const want = fw.dist[0][fw.index.get(t.id) as number];
        const res = bellmanFord(g, s, t.id);
        expect(res.negativeCycle).toBe(false);
        expect(res.found).toBe(Number.isFinite(want));
        if (res.found) expect(res.cost as number).toBeCloseTo(want, 9);
      }
    }
    expect(usable).toBeGreaterThan(50);
  });

  it('com pesos negativos e ciclo, Bellman-Ford sinaliza o ciclo quando ele é alcançável', () => {
    let flagged = 0;
    let cycles = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const g = randomGraph({ nodes: 7, edges: 14, directed: true, minWeight: -4, maxWeight: 10, seed: seed + 9000 });
      const fw = floydWarshall(g);
      // ciclo negativo alcançável a partir de n0: existe v alcançável com dist[v][v] < 0
      const reachableCycle = g.nodes.some((_v, i) => fw.dist[i][i] < 0 && Number.isFinite(fw.dist[0][i]));
      const res = bellmanFord(g, g.nodes[0].id, g.nodes[g.nodes.length - 1].id);
      expect(res.negativeCycle, `seed ${seed}`).toBe(reachableCycle);
      if (reachableCycle) {
        cycles++;
        if (res.cycle.length > 0) flagged++;
      }
    }
    expect(cycles).toBeGreaterThan(20);
    expect(flagged).toBe(cycles);
  });

  it('em grafos pequenos, o custo mínimo e o número mínimo de arestas batem com a enumeração exaustiva', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = rng(seed);
      const n = 2 + Math.floor(r() * 6);
      const g = randomGraph({ nodes: n, edges: Math.floor(r() * n * 2), directed: r() < 0.5, minWeight: 1, maxWeight: 9, seed: seed + 100 });
      const s = g.nodes[0].id;
      const t = g.nodes[n - 1].id;
      const want = bruteForce(g, s, t);
      const d = dijkstra(g, s, t);
      const b = bfs(g, s, t);
      expect(d.found).toBe(want !== null);
      expect(b.found).toBe(want !== null);
      if (want) {
        expect(d.cost).toBe(want.cost);
        expect(b.hops).toBe(want.hops);
        expect(b.cost as number).toBeGreaterThanOrEqual(want.cost);
      }
    }
  });

  it('nenhum algoritmo falha com origem igual ao destino', () => {
    const g = randomGraph({ nodes: 6, edges: 8, directed: false, seed: 3 });
    for (const a of ALGORITHMS) {
      const r = a.run(g, 'n0', 'n0');
      expect(r.found).toBe(true);
      expect(r.path).toEqual(['n0']);
      expect(r.cost).toBe(0);
    }
  });
});
