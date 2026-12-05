// Mede os algoritmos em grafos aleatórios reproduzíveis. Uso: npx vite-node scripts/benchmark.ts
import { ALGORITHMS } from '../src/algorithms';
import { gridGraph, pickEndpoints, randomGraph } from '../src/algorithms/generators';
import type { Graph } from '../src/algorithms';

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

function table(title: string, g: Graph, s: string, t: string, reps = 9) {
  console.log(`\n### ${title}\n`);
  console.log(`Grafo: ${g.nodes.length} vértices, ${g.edges.length} arestas, ${g.directed ? 'direcionado' : 'não direcionado'}.\n`);
  console.log('| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const a of ALGORITHMS) {
    const runs = Array.from({ length: reps }, () => a.run(g, s, t));
    const r = runs[0];
    console.log(`| ${a.name} | ${r.found ? 'sim' : r.error ? 'recusado' : 'não'} | ${r.cost ?? '-'} | ${r.hops ?? '-'} | ${r.stats.expanded} | ${r.stats.edgesExamined} | ${r.stats.relaxations} | ${median(runs.map((x) => x.stats.timeMs)).toFixed(3)} |`);
  }
}

for (const n of [100, 500, 2000, 5000, 20000]) {
  const g = randomGraph({ nodes: n, edges: n * 4, directed: true, seed: 2027 + n, minWeight: 1, maxWeight: 50 });
  const ends = pickEndpoints(g);
  table(`Aleatório direcionado, ${n} vértices`, g, ends.source, ends.target, n >= 20000 ? 3 : 9);
}
const grid = gridGraph(100, 100, 10, 0.2, 5);
table('Grade 100 x 100 com 20% de obstáculos (A* se beneficia da heurística)', grid, grid.nodes[0].id, grid.nodes[grid.nodes.length - 1].id);
