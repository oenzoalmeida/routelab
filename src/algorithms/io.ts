import type { Graph, GEdge, GNode, Metric } from './types';

export const FORMAT = 'routelab-graph';
export const FORMAT_VERSION = 1;
export const MAX_NODES = 500;
export const MAX_EDGES = 5000;
export const MAX_FILE_BYTES = 1_000_000;

const METRICS: Metric[] = ['distance', 'time', 'cost'];

export function exportGraph(graph: Graph, source?: string, target?: string): string {
  return JSON.stringify(
    {
      format: FORMAT,
      version: FORMAT_VERSION,
      directed: graph.directed,
      metric: graph.metric,
      source: source ?? null,
      target: target ?? null,
      nodes: graph.nodes.map((n) => ({ id: n.id, label: n.label, x: n.x, y: n.y })),
      edges: graph.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, weight: e.weight })),
    },
    null,
    2,
  );
}

export type ImportResult =
  | { ok: true; graph: Graph; source: string | null; target: string | null }
  | { ok: false; error: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Valida o JSON importado. Não confia em nenhum campo: tipos, limites, referências e duplicatas são checados. */
export function importGraph(text: string): ImportResult {
  if (text.length > MAX_FILE_BYTES) return { ok: false, error: 'Arquivo grande demais (limite de 1 MB).' };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (!isRecord(data) || data.format !== FORMAT) return { ok: false, error: 'Formato não reconhecido. Esperado "routelab-graph".' };
  if (data.version !== FORMAT_VERSION) return { ok: false, error: `Versão não suportada: ${String(data.version)}.` };
  if (typeof data.directed !== 'boolean') return { ok: false, error: 'O campo "directed" deve ser verdadeiro ou falso.' };
  const metric = data.metric as Metric;
  if (!METRICS.includes(metric)) return { ok: false, error: 'O campo "metric" deve ser distance, time ou cost.' };
  if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) return { ok: false, error: 'Faltam as listas "nodes" e "edges".' };
  if (data.nodes.length > MAX_NODES) return { ok: false, error: `Vértices demais (limite ${MAX_NODES}).` };
  if (data.edges.length > MAX_EDGES) return { ok: false, error: `Arestas demais (limite ${MAX_EDGES}).` };

  const nodes: GNode[] = [];
  const ids = new Set<string>();
  for (const raw of data.nodes) {
    if (!isRecord(raw)) return { ok: false, error: 'Vértice inválido.' };
    const { id, label, x, y } = raw;
    if (typeof id !== 'string' || id.length === 0 || id.length > 40) return { ok: false, error: 'Identificador de vértice inválido.' };
    if (ids.has(id)) return { ok: false, error: `Vértice duplicado: ${id}.` };
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return { ok: false, error: `Coordenadas inválidas no vértice ${id}.` };
    }
    ids.add(id);
    nodes.push({ id, label: typeof label === 'string' ? label.slice(0, 40) : id, x, y });
  }
  const edges: GEdge[] = [];
  const edgeIds = new Set<string>();
  for (const raw of data.edges) {
    if (!isRecord(raw)) return { ok: false, error: 'Aresta inválida.' };
    const { id, from, to, weight } = raw;
    if (typeof id !== 'string' || id.length === 0 || id.length > 60) return { ok: false, error: 'Identificador de aresta inválido.' };
    if (edgeIds.has(id)) return { ok: false, error: `Aresta duplicada: ${id}.` };
    if (typeof from !== 'string' || typeof to !== 'string' || !ids.has(from) || !ids.has(to)) {
      return { ok: false, error: `A aresta ${id} aponta para um vértice inexistente.` };
    }
    if (typeof weight !== 'number' || !Number.isFinite(weight)) return { ok: false, error: `Peso inválido na aresta ${id}.` };
    edgeIds.add(id);
    edges.push({ id, from, to, weight });
  }
  const source = typeof data.source === 'string' && ids.has(data.source) ? data.source : null;
  const target = typeof data.target === 'string' && ids.has(data.target) ? data.target : null;
  return { ok: true, graph: { directed: data.directed, metric, nodes, edges }, source, target };
}
