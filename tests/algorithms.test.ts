import { describe, expect, it } from 'vitest';
import { ALGORITHMS, astar, bellmanFord, bfs, compareAll, dfs, dijkstra, heuristicScale, runAlgorithm } from '../src/algorithms';
import { MinHeap } from '../src/algorithms/heap';
import type { Graph } from '../src/algorithms';

const mk = (directed: boolean, ns: [string, number, number][], es: [string, string, number][]): Graph => ({
  directed,
  metric: 'cost',
  nodes: ns.map(([id, x, y]) => ({ id, label: id, x, y })),
  edges: es.map(([from, to, weight], i) => ({ id: `e${i}`, from, to, weight })),
});

const diamond = mk(
  false,
  [['A', 0, 0], ['B', 100, 0], ['C', 100, 100], ['D', 200, 50]],
  [['A', 'B', 1], ['A', 'C', 5], ['B', 'C', 1], ['B', 'D', 10], ['C', 'D', 2]],
);

describe('heap', () => {
  it('devolve em ordem crescente com desempate estável', () => {
    const h = new MinHeap<string>();
    [[3, 'c'], [1, 'a1'], [2, 'b'], [1, 'a2'], [0, 'z']].forEach(([k, v]) => h.push(k as number, v as string));
    const out: string[] = [];
    while (h.size) out.push((h.pop() as { value: string }).value);
    expect(out).toEqual(['z', 'a1', 'a2', 'b', 'c']);
  });
});

describe('algoritmos', () => {
  it('Dijkstra encontra A, B, C, D com custo 4', () => {
    const r = dijkstra(diamond, 'A', 'D');
    expect(r.path).toEqual(['A', 'B', 'C', 'D']);
    expect(r.cost).toBe(4);
    expect(r.guaranteesOptimal).toBe(true);
  });

  it('BFS minimiza arestas e não garante custo: A, C, D custa 7', () => {
    const r = bfs(diamond, 'A', 'D');
    expect(r.hops).toBe(2);
    expect(r.cost).toBeGreaterThan(4);
    expect(r.guaranteesOptimal).toBe(false);
  });

  it('DFS encontra um caminho sem garantia', () => {
    const r = dfs(diamond, 'A', 'D');
    expect(r.found).toBe(true);
    expect(r.guaranteesOptimal).toBe(false);
  });

  it('grafo direcionado respeita o sentido das arestas', () => {
    const g = mk(true, [['A', 0, 0], ['B', 10, 0]], [['A', 'B', 1]]);
    expect(dijkstra(g, 'A', 'B').found).toBe(true);
    for (const a of ALGORITHMS) expect(a.run(g, 'B', 'A').found).toBe(false);
  });

  it('o mesmo grafo não direcionado permite ir e voltar', () => {
    const g = mk(false, [['A', 0, 0], ['B', 10, 0]], [['A', 'B', 1]]);
    for (const a of ALGORITHMS) expect(a.run(g, 'B', 'A').found).toBe(true);
  });

  it('arestas paralelas: usa a mais barata', () => {
    const g = mk(true, [['A', 0, 0], ['B', 10, 0]], [['A', 'B', 9], ['A', 'B', 2]]);
    expect(dijkstra(g, 'A', 'B').cost).toBe(2);
    expect(bellmanFord(g, 'A', 'B').cost).toBe(2);
  });

  it('laço (aresta de um vértice nele mesmo) não quebra nada', () => {
    const g = mk(true, [['A', 0, 0], ['B', 10, 0]], [['A', 'A', 1], ['A', 'B', 3]]);
    for (const a of ALGORITHMS) expect(a.run(g, 'A', 'B').found).toBe(true);
  });

  it('aresta de peso zero é aceita', () => {
    const g = mk(true, [['A', 0, 0], ['B', 10, 0], ['C', 20, 0]], [['A', 'B', 0], ['B', 'C', 0]]);
    expect(dijkstra(g, 'A', 'C').cost).toBe(0);
    expect(astar(g, 'A', 'C').cost).toBe(0);
  });

  it('destino ou origem inexistente retorna erro, sem lançar', () => {
    for (const a of ALGORITHMS) {
      expect(a.run(diamond, 'A', 'Z').error).toBe('missing-endpoint');
      expect(a.run(diamond, 'Z', 'A').error).toBe('missing-endpoint');
    }
  });

  it('grafo vazio e vértice isolado', () => {
    const empty: Graph = { directed: false, metric: 'cost', nodes: [], edges: [] };
    expect(dijkstra(empty, 'A', 'B').error).toBe('missing-endpoint');
    const iso = mk(false, [['A', 0, 0], ['B', 5, 5]], []);
    for (const a of ALGORITHMS) expect(a.run(iso, 'A', 'B').found).toBe(false);
  });

  it('runAlgorithm rejeita identificador desconhecido', () => {
    expect(() => runAlgorithm('xyz' as never, diamond, 'A', 'D')).toThrow();
  });
});

describe('pesos negativos e ciclos negativos', () => {
  const neg = mk(
    true,
    [['S', 0, 0], ['A', 1, 0], ['B', 2, 0], ['C', 3, 0], ['T', 4, 0]],
    [['S', 'A', 4], ['S', 'B', 5], ['B', 'A', -3], ['A', 'C', 2], ['B', 'C', 6], ['C', 'T', 3]],
  );
  it('Bellman-Ford resolve; Dijkstra e A* recusam', () => {
    const r = bellmanFord(neg, 'S', 'T');
    expect(r.cost).toBe(7);
    expect(r.path).toEqual(['S', 'B', 'A', 'C', 'T']);
    expect(r.negativeCycle).toBe(false);
    expect(dijkstra(neg, 'S', 'T').error).toBe('negative-weight');
    expect(astar(neg, 'S', 'T').error).toBe('negative-weight');
  });

  const cyc = mk(
    true,
    [['S', 0, 0], ['A', 1, 0], ['B', 2, 0], ['C', 3, 0], ['T', 4, 0]],
    [['S', 'A', 1], ['A', 'B', 1], ['B', 'C', -5], ['C', 'A', 1], ['B', 'T', 1]],
  );
  it('detecta ciclo negativo alcançável e lista seus vértices', () => {
    const r = bellmanFord(cyc, 'S', 'T');
    expect(r.negativeCycle).toBe(true);
    expect(r.found).toBe(false);
    expect([...r.cycle].sort()).toEqual(['A', 'B', 'C']);
  });

  it('ciclo negativo inalcançável a partir da origem é ignorado', () => {
    const g = mk(
      true,
      [['S', 0, 0], ['T', 1, 0], ['X', 2, 0], ['Y', 3, 0]],
      [['S', 'T', 2], ['X', 'Y', -3], ['Y', 'X', 1]],
    );
    const r = bellmanFord(g, 'S', 'T');
    expect(r.negativeCycle).toBe(false);
    expect(r.cost).toBe(2);
  });

  it('com ciclo negativo, destino fora da influência do ciclo ainda tem custo definido', () => {
    const g = mk(
      true,
      [['S', 0, 0], ['A', 1, 0], ['B', 2, 0], ['T', 3, 0], ['U', 4, 0]],
      [['S', 'A', 1], ['A', 'B', -2], ['B', 'A', 1], ['S', 'T', 7], ['B', 'U', 1]],
    );
    const ok = bellmanFord(g, 'S', 'T');
    expect(ok.negativeCycle).toBe(true);
    expect(ok.found).toBe(true);
    expect(ok.cost).toBe(7);
    const bad = bellmanFord(g, 'S', 'U');
    expect(bad.found).toBe(false);
    expect(bad.negativeCycle).toBe(true);
  });

  it('aresta negativa em grafo não direcionado é ciclo negativo', () => {
    const g = mk(false, [['A', 0, 0], ['B', 1, 0]], [['A', 'B', -1]]);
    expect(bellmanFord(g, 'A', 'B').negativeCycle).toBe(true);
  });
});

describe('A*', () => {
  it('a escala da heurística nunca superestima: h <= custo real em todas as arestas', () => {
    const s = heuristicScale(diamond);
    for (const e of diamond.edges) {
      const a = diamond.nodes.find((n) => n.id === e.from)!;
      const b = diamond.nodes.find((n) => n.id === e.to)!;
      expect(s * Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(e.weight + 1e-9);
    }
  });

  it('heurística "none" equivale ao Dijkstra em expansões', () => {
    const a = astar(diamond, 'A', 'D', { heuristic: 'none' });
    const d = dijkstra(diamond, 'A', 'D');
    expect(a.cost).toBe(d.cost);
    expect(a.stats.expanded).toBe(d.stats.expanded);
  });

  it('grafo sem posições úteis degenera para h = 0 e continua correto', () => {
    const g = mk(false, [['A', 5, 5], ['B', 5, 5], ['C', 5, 5]], [['A', 'B', 2], ['B', 'C', 2], ['A', 'C', 9]]);
    expect(heuristicScale(g)).toBe(0);
    expect(astar(g, 'A', 'C').cost).toBe(4);
  });
});

describe('passos e estatísticas', () => {
  it('trace desligado não grava passos; ligado grava início, fim e estados coerentes', () => {
    expect(dijkstra(diamond, 'A', 'D').steps).toHaveLength(0);
    const r = dijkstra(diamond, 'A', 'D', { trace: true });
    expect(r.steps[0].kind).toBe('init');
    expect(r.steps[r.steps.length - 1].kind).toBe('found');
    for (const s of r.steps) for (const v of s.visited) expect(Object.keys(s.dist)).toContain(v);
    expect(r.stats.expanded).toBeGreaterThan(0);
    expect(r.stats.relaxations).toBeGreaterThan(0);
  });

  it('Dijkstra encerra ao fechar o destino', () => {
    const r = dijkstra(diamond, 'A', 'B', { trace: true });
    expect(r.steps.filter((s) => s.kind === 'visit').length).toBe(2);
  });

  it('compareAll retorna os cinco algoritmos e tempo não negativo', () => {
    const out = compareAll(diamond, 'A', 'D', { repeats: 3 });
    expect(out.map((o) => o.algorithm)).toEqual(['bfs', 'dfs', 'dijkstra', 'astar', 'bellman-ford']);
    for (const o of out) expect(o.stats.timeMs).toBeGreaterThanOrEqual(0);
  });
});

describe('regressões do refinamento final', () => {
  it('Bellman-Ford mede passagens, não vértices expandidos', () => {
    const r = bellmanFord(diamond, 'A', 'D');
    expect(r.stats.expanded).toBe(0);
    expect(r.stats.passes).toBeGreaterThan(0);
    expect(r.stats.relaxations).toBeGreaterThan(0);
  });

  it('Dijkstra, BFS, DFS e A* não têm passagens', () => {
    for (const run of [dijkstra, bfs, dfs, astar]) {
      expect(run(diamond, 'A', 'D').stats.passes).toBeUndefined();
    }
  });

  it('gravação de passos respeita o limite de segurança e sinaliza o corte', () => {
    // Pior caso do Bellman-Ford com arestas agrupadas por origem: o caminho desce na ordem
    // contrária à dos grupos, então cada passagem só propaga uma melhora.
    const n = 150;
    const ns: [string, number, number][] = Array.from({ length: n }, (_, i) => [`n${i}`, i * 10, 0]);
    const es: [string, string, number][] = [];
    for (let i = 1; i < n; i++) es.push([`n${i}`, `n${i - 1}`, 1]);
    for (let i = 0; i + 2 < n; i++) es.push([`n${i}`, `n${i + 2}`, 50]);
    const g = mk(true, ns, es);
    const r = bellmanFord(g, `n${n - 1}`, 'n0', { trace: true });
    expect(r.steps.length).toBeLessThanOrEqual(10000);
    expect(r.stepsTruncated).toBe(true);
    expect(r.found).toBe(true);
    expect(r.cost).toBe(n - 1);
  });

  it('sem corte, stepsTruncated fica ausente', () => {
    const r = dijkstra(diamond, 'A', 'D', { trace: true });
    expect(r.stepsTruncated).toBeUndefined();
  });

  it('A* informa a escala aplicada à heurística', () => {
    const r = astar(diamond, 'A', 'D');
    expect(r.heuristicScale).toBeGreaterThan(0);
    const r0 = astar(diamond, 'A', 'D', { heuristic: 'none' });
    expect(r0.heuristicScale).toBe(0);
  });

  it('ciclo negativo desconectado não afasta o resultado nem liga o aviso', () => {
    const g = mk(
      true,
      [['S', 0, 0], ['T', 100, 0], ['X', 0, 100], ['Y', 50, 100]],
      [['S', 'T', 3], ['X', 'Y', -2], ['Y', 'X', 1]],
    );
    const r = bellmanFord(g, 'S', 'T');
    expect(r.negativeCycle).toBe(false);
    expect(r.found).toBe(true);
    expect(r.cost).toBe(3);
  });

  it('ciclo negativo alcançável sem influência sobre o destino: avisa e entrega o custo', () => {
    const g = mk(
      true,
      [['S', 0, 0], ['A', 50, 0], ['B', 100, 50], ['T', 200, 0]],
      [['S', 'A', 1], ['A', 'B', -3], ['B', 'A', 1], ['S', 'T', 5]],
    );
    const r = bellmanFord(g, 'S', 'T');
    expect(r.negativeCycle).toBe(true);
    expect(r.found).toBe(true);
    expect(r.cost).toBe(5);
    expect(r.guaranteesOptimal).toBe(true);
  });

  it('ciclo negativo que compromete o destino: sem custo mínimo', () => {
    const g = mk(
      true,
      [['S', 0, 0], ['A', 50, 0], ['B', 100, 50], ['T', 200, 0]],
      [['S', 'A', 1], ['A', 'B', -3], ['B', 'A', 1], ['B', 'T', 2]],
    );
    const r = bellmanFord(g, 'S', 'T');
    expect(r.negativeCycle).toBe(true);
    expect(r.found).toBe(false);
    expect(r.guaranteesOptimal).toBe(false);
  });
});
