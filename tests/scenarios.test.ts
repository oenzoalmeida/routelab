import { describe, expect, it } from 'vitest';
import { ALGORITHMS, astar, bellmanFord, bfs, dfs, dijkstra } from '../src/algorithms';
import { SCENARIOS } from '../src/algorithms/scenarios';
import { exportGraph, importGraph, MAX_NODES } from '../src/algorithms/io';
import { gridGraph, randomGraph } from '../src/algorithms/generators';
import { floydWarshall } from './reference';

const sc = (id: string) => SCENARIOS.find((s) => s.id === id)!;

describe('cenários de demonstração: o que o texto afirma é verdadeiro', () => {
  it('todos os cenários têm vértices de origem e destino válidos e arestas consistentes', () => {
    for (const s of SCENARIOS) {
      const ids = new Set(s.graph.nodes.map((n) => n.id));
      expect(ids.has(s.source), s.id).toBe(true);
      expect(ids.has(s.target), s.id).toBe(true);
      for (const e of s.graph.edges) {
        expect(ids.has(e.from) && ids.has(e.to), s.id).toBe(true);
      }
      expect(ids.size).toBe(s.graph.nodes.length);
    }
  });

  it('cidade: Dijkstra e A* têm o mesmo custo; A* expande menos ou igual; BFS pode custar mais', () => {
    const s = sc('cidade');
    const d = dijkstra(s.graph, s.source, s.target);
    const a = astar(s.graph, s.source, s.target);
    const b = bfs(s.graph, s.source, s.target);
    expect(a.cost).toBe(d.cost);
    expect(a.stats.expanded).toBeLessThanOrEqual(d.stats.expanded);
    expect(b.cost as number).toBeGreaterThanOrEqual(d.cost as number);
    const fw = floydWarshall(s.graph);
    expect(d.cost).toBe(fw.dist[fw.index.get(s.source)!][fw.index.get(s.target)!]);
  });

  it('atalho caro: BFS custa 100, os demais 40', () => {
    const s = sc('atalho-caro');
    expect(bfs(s.graph, s.source, s.target).cost).toBe(100);
    expect(dijkstra(s.graph, s.source, s.target).cost).toBe(40);
    expect(astar(s.graph, s.source, s.target).cost).toBe(40);
    expect(bellmanFord(s.graph, s.source, s.target).cost).toBe(40);
  });

  it('peso negativo: Bellman-Ford dá 7, Dijkstra recusa', () => {
    const s = sc('peso-negativo');
    expect(bellmanFord(s.graph, s.source, s.target).cost).toBe(7);
    expect(dijkstra(s.graph, s.source, s.target).error).toBe('negative-weight');
  });

  it('ciclo negativo: detectado com os vértices A, B, C, D', () => {
    const s = sc('ciclo-negativo');
    const r = bellmanFord(s.graph, s.source, s.target);
    expect(r.negativeCycle).toBe(true);
    expect([...r.cycle].sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('desconexo: nenhum algoritmo encontra caminho', () => {
    const s = sc('desconexo');
    for (const a of ALGORITHMS) expect(a.run(s.graph, s.source, s.target).found, a.id).toBe(false);
  });

  it('cíclico: DFS e BFS custam mais que o mínimo de 12', () => {
    const s = sc('ciclico');
    expect(dijkstra(s.graph, s.source, s.target).cost).toBe(12);
    expect(dfs(s.graph, s.source, s.target).cost as number).toBeGreaterThan(12);
    expect(bfs(s.graph, s.source, s.target).cost as number).toBeGreaterThan(12);
  });

  it('grade: destino alcançável e A* expande menos que Dijkstra com o mesmo custo', () => {
    const s = sc('grade');
    const d = dijkstra(s.graph, s.source, s.target);
    const a = astar(s.graph, s.source, s.target);
    expect(d.found).toBe(true);
    expect(a.cost).toBe(d.cost);
    expect(a.stats.expanded).toBeLessThan(d.stats.expanded);
  });
});

describe('importação e exportação', () => {
  it('ida e volta preserva o grafo', () => {
    for (const s of SCENARIOS) {
      const text = exportGraph(s.graph, s.source, s.target);
      const back = importGraph(text);
      expect(back.ok).toBe(true);
      if (back.ok) {
        expect(back.graph).toEqual(s.graph);
        expect(back.source).toBe(s.source);
        expect(back.target).toBe(s.target);
      }
    }
  });

  const bad = (obj: unknown) => importGraph(JSON.stringify(obj));
  const base = {
    format: 'routelab-graph', version: 1, directed: true, metric: 'cost',
    nodes: [{ id: 'a', label: 'a', x: 0, y: 0 }, { id: 'b', label: 'b', x: 1, y: 1 }],
    edges: [{ id: 'e1', from: 'a', to: 'b', weight: 2 }],
  };

  it('rejeita entradas malformadas com mensagem em português', () => {
    expect(importGraph('{nao json').ok).toBe(false);
    expect(bad([]).ok).toBe(false);
    expect(bad({ ...base, format: 'outro' }).ok).toBe(false);
    expect(bad({ ...base, version: 2 }).ok).toBe(false);
    expect(bad({ ...base, directed: 'sim' }).ok).toBe(false);
    expect(bad({ ...base, metric: 'peso' }).ok).toBe(false);
    expect(bad({ ...base, nodes: [...base.nodes, base.nodes[0]] }).ok).toBe(false);
    expect(bad({ ...base, edges: [{ id: 'e1', from: 'a', to: 'zzz', weight: 1 }] }).ok).toBe(false);
    expect(bad({ ...base, edges: [{ id: 'e1', from: 'a', to: 'b', weight: 'x' }] }).ok).toBe(false);
    expect(bad({ ...base, edges: [{ id: 'e1', from: 'a', to: 'b', weight: null }] }).ok).toBe(false);
    expect(bad({ ...base, nodes: [{ id: 'a', x: 'q', y: 0 }] }).ok).toBe(false);
    const r = importGraph('{x');
    if (!r.ok) expect(r.error).toMatch(/JSON/);
  });

  it('rejeita acima dos limites e não carrega campos desconhecidos', () => {
    const many = Array.from({ length: MAX_NODES + 1 }, (_, i) => ({ id: `n${i}`, x: 0, y: 0 }));
    expect(bad({ ...base, nodes: many, edges: [] }).ok).toBe(false);
    expect(importGraph('x'.repeat(1_000_001)).ok).toBe(false);
    const r = bad({ ...base, nodes: [{ id: 'a', x: 0, y: 0, evil: '<img src=x>' }, base.nodes[1]], __proto__x: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(Object.keys(r.graph.nodes[0]).sort()).toEqual(['id', 'label', 'x', 'y']);
  });

  it('texto de rótulo malicioso é apenas dado (nenhuma execução)', () => {
    const r = bad({ ...base, nodes: [{ id: 'a', label: '<script>alert(1)</script>', x: 0, y: 0 }, base.nodes[1]] });
    expect(r.ok).toBe(true);
  });
});

describe('escala e desempenho', () => {
  it('grafo de 5.000 vértices e 20.000 arestas: todos os algoritmos terminam rápido e concordam', () => {
    const g = randomGraph({ nodes: 5000, edges: 20000, directed: true, seed: 42, minWeight: 1, maxWeight: 50 });
    const t0 = Date.now();
    const d = dijkstra(g, 'n0', 'n4999');
    const a = astar(g, 'n0', 'n4999');
    const b = bellmanFord(g, 'n0', 'n4999');
    bfs(g, 'n0', 'n4999');
    dfs(g, 'n0', 'n4999');
    expect(Date.now() - t0).toBeLessThan(15000);
    expect(a.found).toBe(d.found);
    expect(b.found).toBe(d.found);
    if (d.found) {
      expect(a.cost).toBe(d.cost);
      expect(b.cost).toBe(d.cost);
    }
  });

  it('DFS não estoura a pilha em um caminho de 50.000 vértices', () => {
    const n = 50000;
    const g = {
      directed: true, metric: 'cost' as const,
      nodes: Array.from({ length: n }, (_, i) => ({ id: `v${i}`, label: '', x: i, y: 0 })),
      edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i}`, from: `v${i}`, to: `v${i + 1}`, weight: 1 })),
    };
    const r = dfs(g, 'v0', `v${n - 1}`);
    expect(r.found).toBe(true);
    expect(r.hops).toBe(n - 1);
    expect(dijkstra(g, 'v0', `v${n - 1}`).cost).toBe(n - 1);
  });

  it('grade 60x60: A* e Dijkstra empatam em custo e A* expande menos', () => {
    const g = gridGraph(60, 60, 10, 0.15, 11);
    const t = g.nodes[g.nodes.length - 1].id;
    const d = dijkstra(g, g.nodes[0].id, t);
    const a = astar(g, g.nodes[0].id, t);
    expect(a.cost).toBe(d.cost);
    expect(a.stats.expanded).toBeLessThan(d.stats.expanded);
  });
});

describe('pickEndpoints', () => {
  it('escolhe um par alcançável com a maior distância em arestas', async () => {
    const { pickEndpoints } = await import('../src/algorithms/generators');
    const g = randomGraph({ nodes: 300, edges: 1200, directed: true, seed: 5 });
    const e = pickEndpoints(g);
    expect(e.hops).toBeGreaterThan(2);
    expect(bfs(g, e.source, e.target).hops).toBe(e.hops);
  });
});
