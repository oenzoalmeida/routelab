import { buildAdjacency, hasNode } from './graph';
import type { AlgorithmId, Arc, Graph, RunOptions, RunResult, RunStats, Step, StepKind } from './types';

export const now = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

/** Estado compartilhado por todos os algoritmos: contadores, predecessores e gravação de passos. */
export class Ctx {
  readonly adj: Map<string, Arc[]>;
  readonly visited = new Set<string>();
  readonly open = new Set<string>();
  readonly dist = new Map<string, number>();
  readonly prev = new Map<string, Arc | null>();
  readonly steps: Step[] = [];
  readonly stats: RunStats = { expanded: 0, edgesExamined: 0, relaxations: 0, maxFrontier: 0, timeMs: 0, passes: 0 };
  readonly trace: boolean;
  /** Limite de segurança para a gravação de passos, para não prender a memória em grafos grandes. */
  static readonly MAX_STEPS = 10_000;
  truncated = false;
  private started = 0;
  private traceTime = 0;

  constructor(
    readonly graph: Graph,
    readonly algorithm: AlgorithmId,
    readonly source: string,
    readonly target: string,
    readonly options: RunOptions,
  ) {
    this.adj = buildAdjacency(graph);
    this.trace = options.trace === true;
  }

  start(): void {
    this.started = now();
  }

  noteFrontier(size: number): void {
    if (size > this.stats.maxFrontier) this.stats.maxFrontier = size;
  }

  snap(kind: StepKind, extra: Partial<Step> = {}): void {
    if (!this.trace) return;
    if (this.steps.length >= Ctx.MAX_STEPS) {
      this.truncated = true;
      return;
    }
    const t0 = now();
    const dist: Record<string, number> = {};
    for (const [k, v] of this.dist) dist[k] = v;
    const prev: Record<string, string | null> = {};
    for (const [k, v] of this.prev) prev[k] = v ? v.from : null;
    this.steps.push({
      kind,
      visited: [...this.visited],
      frontier: [...this.open],
      dist,
      prev,
      ...extra,
    });
    this.traceTime += now() - t0;
  }

  /** Reconstrói o caminho pela cadeia de predecessores. Interrompe em ciclos de predecessores. */
  reconstruct(): { path: string[]; cost: number; hops: number } | null {
    if (!this.prev.has(this.target) && this.target !== this.source) return null;
    const path = [this.target];
    let cost = 0;
    let cur = this.target;
    let guard = this.graph.nodes.length + 1;
    while (cur !== this.source) {
      const arc = this.prev.get(cur);
      if (!arc || guard-- <= 0) return null;
      cost += arc.weight;
      cur = arc.from;
      path.push(cur);
    }
    path.reverse();
    return { path, cost, hops: path.length - 1 };
  }

  finish(partial: Partial<RunResult> & { found: boolean; guaranteesOptimal: boolean }): RunResult {
    this.stats.timeMs = Math.max(0, now() - this.started - this.traceTime);
    if (this.stats.passes === 0) delete this.stats.passes;
    return {
      stepsTruncated: this.truncated || undefined,
      algorithm: this.algorithm,
      source: this.source,
      target: this.target,
      path: [],
      cost: null,
      hops: null,
      negativeCycle: false,
      cycle: [],
      stats: this.stats,
      steps: this.steps,
      ...partial,
    };
  }
}

export function precheck(
  graph: Graph,
  algorithm: AlgorithmId,
  source: string,
  target: string,
): RunResult | null {
  if (!hasNode(graph, source) || !hasNode(graph, target)) {
    return {
      algorithm,
      source,
      target,
      found: false,
      path: [],
      cost: null,
      hops: null,
      guaranteesOptimal: false,
      negativeCycle: false,
      cycle: [],
      error: 'missing-endpoint',
      stats: { expanded: 0, edgesExamined: 0, relaxations: 0, maxFrontier: 0, timeMs: 0 },
      steps: [],
    };
  }
  return null;
}
