import { astar } from './astar';
import { bellmanFord } from './bellmanFord';
import { bfs } from './bfs';
import { dfs } from './dfs';
import { dijkstra } from './dijkstra';
import type { AlgorithmCategory, AlgorithmId, Graph, RunOptions, RunResult } from './types';

export * from './types';
export { astar, heuristicScale } from './astar';
export { bellmanFord } from './bellmanFord';
export { bfs } from './bfs';
export { dfs } from './dfs';
export { dijkstra } from './dijkstra';
export { buildAdjacency, pathCost } from './graph';

export interface AlgorithmInfo {
  id: AlgorithmId;
  name: string;
  category: AlgorithmCategory;
  run: (graph: Graph, source: string, target: string, options?: RunOptions) => RunResult;
}

export const ALGORITHMS: AlgorithmInfo[] = [
  { id: 'bfs', name: 'BFS', category: 'search', run: bfs },
  { id: 'dfs', name: 'DFS', category: 'search', run: dfs },
  { id: 'dijkstra', name: 'Dijkstra', category: 'shortest-path', run: dijkstra },
  { id: 'astar', name: 'A*', category: 'shortest-path', run: astar },
  { id: 'bellman-ford', name: 'Bellman-Ford', category: 'shortest-path', run: bellmanFord },
];

export function runAlgorithm(
  id: AlgorithmId,
  graph: Graph,
  source: string,
  target: string,
  options: RunOptions = {},
): RunResult {
  const info = ALGORITHMS.find((a) => a.id === id);
  if (!info) throw new Error(`Algoritmo desconhecido: ${id}`);
  return info.run(graph, source, target, options);
}

/** Executa todos os algoritmos e mede o tempo pela mediana de `repeats` execuções sem gravação de passos. */
export function compareAll(
  graph: Graph,
  source: string,
  target: string,
  options: { heuristic?: 'euclidean' | 'none'; repeats?: number } = {},
): RunResult[] {
  const repeats = Math.max(1, options.repeats ?? 5);
  return ALGORITHMS.map((a) => {
    // Aquecimento: uma execução fora da medição, para amortecer custos de primeira vez do motor JS.
    a.run(graph, source, target, { heuristic: options.heuristic });
    const first = a.run(graph, source, target, { heuristic: options.heuristic });
    const times = [first.stats.timeMs];
    for (let i = 1; i < repeats; i++) {
      times.push(a.run(graph, source, target, { heuristic: options.heuristic }).stats.timeMs);
    }
    times.sort((x, y) => x - y);
    first.stats.timeMs = times[Math.floor(times.length / 2)];
    return first;
  });
}
