import { describe, expect, it } from 'vitest';
import { exportGraph, importGraph, MAX_EDGES, MAX_FILE_BYTES, MAX_NODES } from '../src/algorithms/io';
import type { Graph } from '../src/algorithms';

const base: Graph = {
  directed: true,
  metric: 'cost',
  nodes: [
    { id: 'a', label: 'A', x: 0, y: 0 },
    { id: 'b', label: 'B', x: 10, y: 0 },
  ],
  edges: [{ id: 'e1', from: 'a', to: 'b', weight: 5 }],
};

const asJson = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ format: 'routelab-graph', version: 1, directed: true, metric: 'cost', source: 'a', target: 'b', nodes: base.nodes, edges: base.edges, ...over });

describe('importação de JSON', () => {
  it('aceita o formato exportado pelo próprio app (ida e volta)', () => {
    const text = exportGraph(base, 'a', 'b');
    const r = importGraph(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.graph.nodes).toHaveLength(2);
      expect(r.graph.edges).toHaveLength(1);
      expect(r.source).toBe('a');
      expect(r.target).toBe('b');
    }
  });

  it('recusa texto que não é JSON', () => {
    expect(importGraph('não é json').ok).toBe(false);
  });

  it('recusa arquivo acima do limite de tamanho', () => {
    const big = asJson({ nodes: base.nodes, edges: base.edges, padding: 'x'.repeat(MAX_FILE_BYTES) });
    const r = importGraph(big);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('grande demais');
  });

  it('recusa formato e versão desconhecidos', () => {
    expect(importGraph(asJson({ format: 'outro' })).ok).toBe(false);
    expect(importGraph(asJson({ version: 99 })).ok).toBe(false);
  });

  it('recusa identificadores de vértice duplicados', () => {
    const r = importGraph(asJson({ nodes: [base.nodes[0], base.nodes[0]] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('duplicado');
  });

  it('recusa identificadores de aresta duplicados', () => {
    const e2 = { id: 'e1', from: 'b', to: 'a', weight: 3 };
    const r = importGraph(asJson({ edges: [base.edges[0], e2] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('duplicada');
  });

  it('recusa pesos não finitos (Infinity via estouro de notação científica)', () => {
    // JSON textual: 1e999 é válido na sintaxe JSON mas estoura para Infinity ao ser lido
    const text = exportGraph(base, 'a', 'b').replace('"weight": 5', '"weight": 1e999');
    expect(text).toContain('1e999');
    const r = importGraph(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Peso inválido');
  });

  it('recusa peso que não é número', () => {
    const r = importGraph(asJson({ edges: [{ id: 'e1', from: 'a', to: 'b', weight: 'cinco' }] }));
    expect(r.ok).toBe(false);
  });

  it('recusa aresta que aponta para vértice inexistente', () => {
    const r = importGraph(asJson({ edges: [{ id: 'e1', from: 'a', to: 'fantasma', weight: 1 }] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('inexistente');
  });

  it('recusa coordenadas não finitas', () => {
    const r = importGraph(asJson({ nodes: [{ id: 'a', label: 'A', x: '0', y: 0 }, base.nodes[1]] }));
    expect(r.ok).toBe(false);
  });

  it('recusa grafo acima dos limites de vértices e arestas', () => {
    const manyNodes = Array.from({ length: MAX_NODES + 1 }, (_, i) => ({ id: `n${i}`, label: `${i}`, x: i, y: 0 }));
    expect(importGraph(asJson({ nodes: manyNodes, edges: [] })).ok).toBe(false);
    const manyEdges = Array.from({ length: MAX_EDGES + 1 }, (_, i) => ({ id: `e${i}`, from: 'a', to: 'b', weight: 1 }));
    expect(importGraph(asJson({ edges: manyEdges })).ok).toBe(false);
  });

  it('rótulo com HTML é tratado como texto, sem execução', () => {
    const r = importGraph(asJson({ nodes: [{ id: 'a', label: '<img src=x onerror=alert(1)>', x: 0, y: 0 }, base.nodes[1]] }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.graph.nodes[0].label).toBe('<img src=x onerror=alert(1)>');
  });

  it('origem e destino que não existem no grafo viram nulos', () => {
    const r = importGraph(asJson({ source: 'nada', target: 'ninguem' }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source).toBeNull();
      expect(r.target).toBeNull();
    }
  });
});
