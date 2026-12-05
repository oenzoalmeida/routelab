// Mede os algoritmos em grafos aleatórios reproduzíveis. Uso: npx vite-node scripts/benchmark.ts > METODOLOGIA-resultados.md
//
// Metodologia:
// - 3 execuções de aquecimento por algoritmo, descartadas, para estabilizar o JIT do V8.
// - Repetições cronometradas: 15 nos grafos menores, 5 no maior; o relógio é o performance.now,
//   cuja resolução no Node é da ordem de microssegundos (em navegadores pode ser mais grossa).
// - Cada célula mostra a mediana e, entre parênteses, o intervalo mínimo-máximo das repetições,
//   para deixar a variabilidade visível em vez de escondida numa média.
import { ALGORITHMS } from '../src/algorithms';
import { gridGraph, pickEndpoints, randomGraph } from '../src/algorithms/generators';
import type { Graph } from '../src/algorithms';

const WARMUP = 3;

const stats = (xs: number[]) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return { med: sorted[Math.floor(sorted.length / 2)], min: sorted[0], max: sorted[sorted.length - 1] };
};

function table(title: string, g: Graph, s: string, t: string, reps = 15) {
  console.log(`\n### ${title}\n`);
  console.log(`Grafo: ${g.nodes.length} vértices, ${g.edges.length} arestas, ${g.directed ? 'direcionado' : 'não direcionado'}, ${reps} repetições após ${WARMUP} de aquecimento.\n`);
  console.log('| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const a of ALGORITHMS) {
    for (let i = 0; i < WARMUP; i++) a.run(g, s, t);
    const runs = Array.from({ length: reps }, () => a.run(g, s, t));
    const r = runs[0];
    const time = stats(runs.map((x) => x.stats.timeMs));
    const isBF = a.id === 'bellman-ford';
    console.log(`| ${a.name} | ${r.found ? 'sim' : r.error ? 'recusado' : 'não'} | ${r.cost ?? '-'} | ${r.hops ?? '-'} | ${isBF ? 'n/a' : r.stats.expanded} | ${r.stats.passes ?? '-'} | ${r.stats.edgesExamined} | ${r.stats.relaxations} | ${time.med.toFixed(3)} (${time.min.toFixed(3)}-${time.max.toFixed(3)}) |`);
  }
}

console.log('Ambiente: Node ' + process.version + ', performance.now do V8. Valores variam de máquina para máquina; compare ordens de grandeza, não décimos de milissegundo.');

for (const n of [100, 500, 2000, 5000, 20000]) {
  const g = randomGraph({ nodes: n, edges: n * 4, directed: true, seed: 2027 + n, minWeight: 1, maxWeight: 50 });
  const ends = pickEndpoints(g);
  table(`Aleatório direcionado, ${n} vértices`, g, ends.source, ends.target, n >= 20000 ? 5 : 15);
}
const grid = gridGraph(100, 100, 10, 0.2, 5);
table('Grade 100 x 100 com 20% de obstáculos (A* se beneficia da heurística)', grid, grid.nodes[0].id, grid.nodes[grid.nodes.length - 1].id);
