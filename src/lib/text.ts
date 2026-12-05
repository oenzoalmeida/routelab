import type { AlgorithmId, Metric, RunResult, Step } from '../algorithms';
import type { Graph } from '../algorithms';

export const METRIC_LABEL: Record<Metric, string> = { distance: 'Distância', time: 'Tempo', cost: 'Custo' };
export const METRIC_UNIT: Record<Metric, string> = { distance: 'km', time: 'min', cost: 'R$' };

export function formatWeight(value: number, metric: Metric): string {
  const v = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
  return metric === 'cost' ? `R$ ${v}` : `${v} ${METRIC_UNIT[metric]}`;
}

export const ALGO_NAME: Record<AlgorithmId, string> = {
  bfs: 'BFS',
  dfs: 'DFS',
  dijkstra: 'Dijkstra',
  astar: 'A*',
  'bellman-ford': 'Bellman-Ford',
};

export const CATEGORY_LABEL = { search: 'Busca', 'shortest-path': 'Menor caminho' } as const;

export const ALGO_BLURB: Record<AlgorithmId, string> = {
  bfs: 'Explora por camadas e minimiza o número de arestas. Ignora os pesos.',
  dfs: 'Aprofunda um ramo por vez. Encontra um caminho, sem garantia de ser curto ou barato.',
  dijkstra: 'Menor custo com pesos não negativos. Fecha sempre o vértice mais barato da fronteira.',
  astar: 'Dijkstra guiado por uma heurística de distância no plano. Mesmo custo mínimo; o ganho de expansões depende do grafo.',
  'bellman-ford': 'Aceita pesos negativos e detecta ciclos negativos alcançáveis. Mais lento: O(V·E).',
};

export function labelOf(graph: Graph, id: string | undefined): string {
  if (!id) return '';
  return graph.nodes.find((n) => n.id === id)?.label || id;
}

export function describeStep(graph: Graph, step: Step, algo: AlgorithmId): string {
  const L = (id?: string) => labelOf(graph, id);
  switch (step.kind) {
    case 'init':
      return `Início em ${L(step.node)}. Custo 0.`;
    case 'visit':
      if (algo === 'bfs') return `Retira ${L(step.node)} da fila e examina seus vizinhos.`;
      if (algo === 'dfs') return step.edgeFrom ? `Desce de ${L(step.edgeFrom)} para ${L(step.node)}.` : `Começa a descida em ${L(step.node)}.`;
      return `Fecha ${L(step.node)}, o mais barato da fronteira. Seu custo ${formatDistance(step, step.node)} é definitivo.`;
    case 'discover':
      return `Descobre ${L(step.node)} a partir de ${L(step.edgeFrom)} e coloca na fila.`;
    case 'relax':
      return `Melhora ${L(step.node)} passando por ${L(step.edgeFrom)}: novo custo ${formatDistance(step, step.node)}.`;
    case 'skip':
      return `Aresta ${L(step.edgeFrom)} para ${L(step.node)} não melhora nada. Ignorada.`;
    case 'pass':
      return `Passagem ${step.pass}: relaxa todas as arestas.`;
    case 'found':
      return `Destino ${L(step.node)} alcançado. Caminho reconstruído pelos predecessores.`;
    case 'unreachable':
      return 'A fronteira esgotou e o destino não foi alcançado. Não existe caminho.';
    case 'negative-cycle':
      return 'Uma passagem extra ainda melhorou custos: existe ciclo negativo alcançável.';
    case 'abort':
      return 'Execução recusada: o grafo tem peso negativo.';
  }
}

function formatDistance(step: Step, id?: string): string {
  if (!id) return '';
  const d = step.dist[id];
  return d === undefined ? '' : String(Number.isInteger(d) ? d : Number(d.toFixed(2)));
}

export function resultHeadline(r: RunResult, graph: Graph): { tone: 'ok' | 'warn' | 'error'; text: string } {
  if (r.error === 'missing-endpoint') return { tone: 'error', text: 'Escolha uma origem e um destino existentes.' };
  if (r.error === 'negative-weight')
    return { tone: 'error', text: `${ALGO_NAME[r.algorithm]} exige pesos não negativos. Há arestas negativas: use o Bellman-Ford.` };
  if (r.negativeCycle && !r.found) {
    const names = r.cycle.map((c) => labelOf(graph, c)).join(', ');
    return {
      tone: 'error',
      text: `Ciclo negativo alcançável (${names}). O custo mínimo até o destino não existe: cada volta no ciclo reduz o custo.`,
    };
  }
  if (!r.found) return { tone: 'warn', text: 'Não existe caminho da origem ao destino neste grafo.' };
  if (r.negativeCycle)
    return { tone: 'warn', text: 'Há ciclo negativo no grafo, mas o destino não depende dele. O custo informado é válido.' };
  return { tone: 'ok', text: 'Caminho encontrado.' };
}
