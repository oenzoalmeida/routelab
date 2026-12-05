import type { Graph, GEdge, GNode } from './types';

/** Gerador pseudoaleatório determinístico (mulberry32), para testes e cenários reproduzíveis. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RandomOptions {
  nodes: number;
  edges: number;
  directed: boolean;
  minWeight?: number;
  maxWeight?: number;
  integer?: boolean;
  seed: number;
  width?: number;
  height?: number;
}

export function randomGraph(o: RandomOptions): Graph {
  const r = rng(o.seed);
  const w = o.width ?? 1000;
  const h = o.height ?? 700;
  const nodes: GNode[] = Array.from({ length: o.nodes }, (_, i) => ({
    id: `n${i}`,
    label: `${i}`,
    x: Math.round(r() * w),
    y: Math.round(r() * h),
  }));
  const lo = o.minWeight ?? 1;
  const hi = o.maxWeight ?? 20;
  const edges: GEdge[] = [];
  const seen = new Set<string>();
  let guard = o.edges * 20 + 100;
  while (edges.length < o.edges && guard-- > 0) {
    const a = Math.floor(r() * o.nodes);
    const b = Math.floor(r() * o.nodes);
    if (a === b) continue;
    const key = o.directed ? `${a}>${b}` : `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const raw = lo + r() * (hi - lo);
    edges.push({ id: `e${edges.length}`, from: `n${a}`, to: `n${b}`, weight: o.integer === false ? raw : Math.round(raw) });
  }
  return { directed: o.directed, metric: 'distance', nodes, edges };
}

/** Grade retangular com pesos euclidianos entre vizinhos (4 direções), útil para comparar Dijkstra e A*. */
export function gridGraph(cols: number, rows: number, spacing = 40, obstacleRate = 0, seed = 1): Graph {
  const r = rng(seed);
  const nodes: GNode[] = [];
  const keep = new Set<string>();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const corner = (i === 0 && j === 0) || (i === cols - 1 && j === rows - 1);
      if (!corner && r() < obstacleRate) continue;
      const id = `g${i}_${j}`;
      keep.add(id);
      nodes.push({ id, label: id, x: i * spacing, y: j * spacing });
    }
  }
  const edges: GEdge[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = `g${i}_${j}`;
      if (!keep.has(a)) continue;
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        const b = `g${i + di}_${j + dj}`;
        if (keep.has(b)) edges.push({ id: `e${edges.length}`, from: a, to: b, weight: spacing });
      }
    }
  }
  return { directed: false, metric: 'distance', nodes, edges };
}

/** Escolhe origem e destino com o maior número de arestas entre si, testando os primeiros vértices como origem. */
export function pickEndpoints(graph: Graph, candidates = 50): { source: string; target: string; hops: number } {
  const adj = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  for (const e of graph.edges) {
    adj.get(e.from)?.push(e.to);
    if (!graph.directed) adj.get(e.to)?.push(e.from);
  }
  let best = { source: graph.nodes[0]?.id ?? '', target: graph.nodes[0]?.id ?? '', hops: -1 };
  for (const start of graph.nodes.slice(0, candidates)) {
    const depth = new Map<string, number>([[start.id, 0]]);
    const queue = [start.id];
    let last = start.id;
    for (let head = 0; head < queue.length; head++) {
      last = queue[head];
      for (const v of adj.get(last) ?? []) {
        if (!depth.has(v)) {
          depth.set(v, (depth.get(last) ?? 0) + 1);
          queue.push(v);
        }
      }
    }
    const hops = depth.get(last) ?? 0;
    if (hops > best.hops) best = { source: start.id, target: last, hops };
  }
  return best;
}
