import { gridGraph } from './generators';
import type { Graph, GEdge, GNode, Metric } from './types';

export interface Scenario {
  id: string;
  name: string;
  summary: string;
  /** O que observar ao executar os algoritmos neste cenário. */
  lesson: string;
  graph: Graph;
  source: string;
  target: string;
}

type NodeSpec = [id: string, x: number, y: number];
type EdgeSpec = [from: string, to: string, weight: number];

function make(directed: boolean, metric: Metric, ns: NodeSpec[], es: EdgeSpec[]): Graph {
  const nodes: GNode[] = ns.map(([id, x, y]) => ({ id, label: id, x, y }));
  const edges: GEdge[] = es.map(([from, to, weight], i) => ({ id: `e${i}`, from, to, weight }));
  return { directed, metric, nodes, edges };
}

const city = make(
  false,
  'distance',
  [
    ['A', 80, 330], ['B', 230, 150], ['C', 250, 440], ['D', 420, 90], ['E', 440, 300],
    ['F', 450, 520], ['G', 640, 170], ['H', 660, 400], ['I', 830, 260], ['J', 900, 470],
  ],
  [
    ['A', 'B', 190], ['A', 'C', 190], ['B', 'D', 200], ['B', 'E', 240], ['C', 'E', 230],
    ['C', 'F', 210], ['D', 'G', 240], ['E', 'G', 250], ['E', 'H', 230], ['F', 'H', 250],
    ['G', 'I', 230], ['H', 'I', 220], ['H', 'J', 250], ['I', 'J', 220], ['A', 'E', 480],
  ],
);

const hops = make(
  false,
  'cost',
  [
    ['S', 80, 300], ['P', 260, 130], ['Q', 480, 130], ['R', 700, 130], ['X', 330, 440], ['Y', 580, 440], ['T', 900, 300],
  ],
  [
    ['S', 'T', 100], ['S', 'P', 10], ['P', 'Q', 10], ['Q', 'R', 10], ['R', 'T', 10], ['S', 'X', 30], ['X', 'Y', 30], ['Y', 'T', 30],
  ],
);

const negative = make(
  true,
  'cost',
  [['S', 90, 320], ['A', 330, 140], ['B', 330, 500], ['C', 620, 320], ['T', 900, 320]],
  [['S', 'A', 4], ['S', 'B', 5], ['B', 'A', -3], ['A', 'C', 2], ['B', 'C', 6], ['C', 'T', 3]],
);

const cycle = make(
  true,
  'cost',
  [['S', 90, 320], ['A', 330, 150], ['B', 560, 150], ['C', 560, 480], ['D', 330, 480], ['T', 900, 320]],
  [['S', 'A', 2], ['A', 'B', 3], ['B', 'C', -6], ['C', 'D', 1], ['D', 'A', 1], ['B', 'T', 4]],
);

const disconnected = make(
  false,
  'distance',
  [
    ['A', 120, 150], ['B', 320, 110], ['C', 250, 330], ['D', 520, 260],
    ['E', 700, 130], ['F', 860, 280], ['G', 760, 470],
  ],
  [['A', 'B', 6], ['A', 'C', 5], ['B', 'C', 3], ['C', 'D', 7], ['B', 'D', 8], ['E', 'F', 4], ['F', 'G', 5], ['E', 'G', 9]],
);

const cyclic = make(
  true,
  'time',
  [
    ['A', 100, 320], ['B', 300, 140], ['C', 520, 140], ['D', 720, 140], ['E', 300, 500], ['F', 520, 500], ['G', 720, 500], ['T', 900, 320],
  ],
  [
    ['A', 'B', 4], ['B', 'C', 4], ['C', 'D', 4], ['D', 'T', 4], ['C', 'B', 1], ['A', 'E', 3], ['E', 'F', 3], ['F', 'G', 3], ['G', 'T', 3], ['F', 'E', 1], ['D', 'A', 2], ['E', 'B', 5],
  ],
);

const gridScenarioGraph = ((): Graph => {
  const g = gridGraph(16, 10, 50, 0.22, 7);
  // Desloca a grade para ficar centralizada na área de desenho.
  return { ...g, nodes: g.nodes.map((n) => ({ ...n, x: n.x + 60, y: n.y + 60 })) };
})();

export const SCENARIOS: Scenario[] = [
  {
    id: 'cidade',
    name: 'Mapa de uma cidade',
    summary: 'Dez cruzamentos, ruas de mão dupla, pesos em quilômetros.',
    lesson:
      'Dijkstra e A* retornam o mesmo custo mínimo. Aqui os pesos acompanham a geometria do mapa, então a heurística é informativa e o A* tende a expandir menos vértices; com pesos sem relação com o desenho, esse ganho desaparece. BFS minimiza o número de ruas e pode devolver um trajeto mais longo em quilômetros.',
    graph: city,
    source: 'A',
    target: 'J',
  },
  {
    id: 'atalho-caro',
    name: 'Atalho caro',
    summary: 'Uma aresta direta custa 100. O caminho por quatro arestas custa 40.',
    lesson:
      'BFS escolhe a aresta direta porque tem menos arestas, mas o custo é maior. Dijkstra, A* e Bellman-Ford encontram o custo 40.',
    graph: hops,
    source: 'S',
    target: 'T',
  },
  {
    id: 'peso-negativo',
    name: 'Pesos negativos sem ciclo',
    summary: 'Grafo direcionado com uma aresta de peso -3 e sem ciclo negativo.',
    lesson:
      'Dijkstra e A* recusam a execução porque exigem pesos não negativos. Bellman-Ford encontra o custo mínimo 7 (S, B, A, C, T). Um Dijkstra que ignorasse o aviso fecharia A com custo 4 e devolveria 9.',
    graph: negative,
    source: 'S',
    target: 'T',
  },
  {
    id: 'ciclo-negativo',
    name: 'Ciclo negativo',
    summary: 'O ciclo A, B, C, D soma -1 e é alcançável a partir da origem.',
    lesson:
      'Bellman-Ford detecta o ciclo negativo e informa que o custo mínimo não está definido: cada volta no ciclo reduz o custo. Dijkstra e A* recusam a execução por causa do peso negativo.',
    graph: cycle,
    source: 'S',
    target: 'T',
  },
  {
    id: 'desconexo',
    name: 'Grafo desconexo',
    summary: 'Dois componentes sem ligação entre si.',
    lesson: 'Origem em um componente e destino em outro: todos os algoritmos informam que não existe caminho, depois de esgotar a região alcançável.',
    graph: disconnected,
    source: 'A',
    target: 'G',
  },
  {
    id: 'ciclico',
    name: 'Grafo direcionado com ciclos',
    summary: 'Duas rotas com laços e retornos, pesos em minutos.',
    lesson:
      'DFS encontra um caminho qualquer, que pode ser mais lento que o mínimo. Os laços não prendem nenhum algoritmo, pois todos marcam os vértices já descobertos.',
    graph: cyclic,
    source: 'A',
    target: 'T',
  },
  {
    id: 'grade',
    name: 'Grade com obstáculos',
    summary: 'Malha de 16 por 10 posições com cerca de 22% de células bloqueadas.',
    lesson:
      'Com pesos iguais ao comprimento no plano, o A* chega ao mesmo custo que o Dijkstra expandindo bem menos vértices. É o caso em que a heurística mais ajuda.',
    graph: gridScenarioGraph,
    source: 'g0_0',
    target: 'g15_9',
  },
];
