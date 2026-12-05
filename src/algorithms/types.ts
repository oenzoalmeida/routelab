export type Metric = 'distance' | 'time' | 'cost';

export interface GNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface GEdge {
  id: string;
  from: string;
  to: string;
  weight: number;
}

export interface Graph {
  directed: boolean;
  metric: Metric;
  nodes: GNode[];
  edges: GEdge[];
}

export type AlgorithmId = 'bfs' | 'dfs' | 'dijkstra' | 'astar' | 'bellman-ford';
export type AlgorithmCategory = 'search' | 'shortest-path';

export type StepKind =
  | 'init'
  | 'visit'
  | 'discover'
  | 'relax'
  | 'skip'
  | 'pass'
  | 'found'
  | 'unreachable'
  | 'negative-cycle'
  | 'abort';

/** Instantâneo do estado do algoritmo após um passo. Só é gravado quando `trace` está ativo. */
export interface Step {
  kind: StepKind;
  /** Vértice em foco no passo, quando houver. */
  node?: string;
  /** Aresta examinada no passo, quando houver. */
  edge?: string;
  /** Vértice de origem da aresta no sentido percorrido. */
  edgeFrom?: string;
  /** Número do ciclo de relaxamento (Bellman-Ford). */
  pass?: number;
  /** Vértices já finalizados ou expandidos. */
  visited: string[];
  /** Vértices descobertos, aguardando expansão. */
  frontier: string[];
  /** Melhor custo conhecido até cada vértice descoberto. */
  dist: Record<string, number>;
  /** Predecessor de cada vértice descoberto. */
  prev: Record<string, string | null>;
}

export interface RunStats {
  /** Vértices expandidos (retirados da fronteira e processados). */
  expanded: number;
  /** Arestas examinadas. */
  edgesExamined: number;
  /** Atualizações bem sucedidas de custo (relaxamentos). */
  relaxations: number;
  /** Maior tamanho da fronteira (fila, pilha ou heap). */
  maxFrontier: number;
  /** Passagens completas de relaxamento (só Bellman-Ford; nos demais, ausente). */
  passes?: number;
  /** Tempo de execução em ms, sem a gravação de passos. */
  timeMs: number;
}

export type RunError = 'missing-endpoint' | 'negative-weight';

export interface RunOptions {
  /** Grava os passos para a visualização. Desligue em grafos grandes ou em medições. */
  trace?: boolean;
  /** Heurística do A*: 'euclidean' usa a distância no plano escalada para ser admissível. */
  heuristic?: 'euclidean' | 'none';
}

export interface RunResult {
  algorithm: AlgorithmId;
  source: string;
  target: string;
  /** Há caminho utilizável entre origem e destino. */
  found: boolean;
  path: string[];
  /** Soma dos pesos das arestas do caminho. */
  cost: number | null;
  /** Número de arestas do caminho. */
  hops: number | null;
  /** O algoritmo garante que o caminho tem custo mínimo para este grafo. */
  guaranteesOptimal: boolean;
  negativeCycle: boolean;
  /** Vértices de um ciclo negativo alcançável a partir da origem. */
  cycle: string[];
  /** Verdadeiro quando a gravação de passos foi cortada pelo limite de segurança. */
  stepsTruncated?: boolean;
  /** Escala aplicada à distância euclidiana na heurística do A*. Zero significa heurística nula. */
  heuristicScale?: number;
  error?: RunError;
  stats: RunStats;
  steps: Step[];
}

export interface Arc {
  edge: string;
  from: string;
  to: string;
  weight: number;
}
