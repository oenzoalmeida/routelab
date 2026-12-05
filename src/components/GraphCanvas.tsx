import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { Graph, Step } from '../algorithms';
import { edgeBetween } from '../algorithms/graph';
import { formatWeight } from '../lib/text';

export type Tool = 'select' | 'vertex' | 'edge' | 'delete' | 'source' | 'target';
export type Selection = { kind: 'node' | 'edge'; id: string } | null;

export const VIEW_W = 1000;
export const VIEW_H = 640;
export const DENSE_LIMIT = 60;

interface Props {
  graph: Graph;
  source: string | null;
  target: string | null;
  tool: Tool;
  selected: Selection;
  step: Step | null;
  pathNodes: string[];
  showDist: boolean;
  onAddNode: (x: number, y: number) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  onAddEdge: (from: string, to: string) => void;
  onSelect: (s: Selection) => void;
  onDelete: (s: NonNullable<Selection>) => void;
  onSetSource: (id: string) => void;
  onSetTarget: (id: string) => void;
}

interface EdgeGeom {
  id: string;
  d: string;
  lx: number;
  ly: number;
  loop: boolean;
}

function geometry(graph: Graph, R: number): Map<string, EdgeGeom> {
  const pos = new Map(graph.nodes.map((n) => [n.id, n]));
  const groups = new Map<string, string[]>();
  for (const e of graph.edges) {
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    groups.set(key, [...(groups.get(key) ?? []), e.id]);
  }
  const out = new Map<string, EdgeGeom>();
  for (const e of graph.edges) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    if (!a || !b) continue;
    if (e.from === e.to) {
      const d = `M ${a.x - 8} ${a.y - R + 2} C ${a.x - 40} ${a.y - 78}, ${a.x + 40} ${a.y - 78}, ${a.x + 8} ${a.y - R + 2}`;
      out.set(e.id, { id: e.id, d, lx: a.x, ly: a.y - 66, loop: true });
      continue;
    }
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    const group = groups.get(key) ?? [e.id];
    const idx = group.indexOf(e.id);
    const offset = (idx - (group.length - 1) / 2) * 46 * (e.from < e.to ? 1 : -1);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (a.x + b.x) / 2 + nx * offset;
    const my = (a.y + b.y) / 2 + ny * offset;
    // Encurta as pontas para a seta ficar fora do círculo do vértice.
    const sx = dx / len;
    const sy = dy / len;
    const tipPad = graph.directed ? R + 5 : R - 2;
    const startX = a.x + sx * (R - 2);
    const startY = a.y + sy * (R - 2);
    const endX = b.x - sx * tipPad;
    const endY = b.y - sy * tipPad;
    const cx = (mx - 0.25 * (a.x + b.x)) * 2;
    const cy = (my - 0.25 * (a.y + b.y)) * 2;
    const d = offset === 0 ? `M ${startX} ${startY} L ${endX} ${endY}` : `M ${startX} ${startY} Q ${cx / 1} ${cy / 1} ${endX} ${endY}`;
    out.set(e.id, { id: e.id, d, lx: mx, ly: my, loop: false });
  }
  return out;
}

export function GraphCanvas(p: Props) {
  const dense = p.graph.nodes.length > DENSE_LIMIT;
  const R = dense ? 9 : 20;
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; moved: boolean } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
  const [pan, setPan] = useState<{ px: number; py: number; vx: number; vy: number; moved: boolean; sel?: { kind: 'edge'; id: string } } | null>(null);

  const clampView = (v: { x: number; y: number; w: number; h: number }) => ({
    ...v,
    x: Math.max(-v.w * 0.8, Math.min(VIEW_W - v.w * 0.2, v.x)),
    y: Math.max(-v.h * 0.8, Math.min(VIEW_H - v.h * 0.2, v.y)),
  });

  const zoom = (factor: number) => {
    setView((v) => {
      const w = Math.max(VIEW_W / 4, Math.min(VIEW_W * 2, v.w * factor));
      const h = (w * VIEW_H) / VIEW_W;
      const cx = v.x + v.w / 2;
      const cy = v.y + v.h / 2;
      return clampView({ x: cx - w / 2, y: cy - h / 2, w, h });
    });
  };

  const resetView = () => setView({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
  const geom = useMemo(() => geometry(p.graph, R), [p.graph, R]);

  const toLocal = (ev: PointerEvent | { clientX: number; clientY: number }) => {
    const svg = svgRef.current as SVGSVGElement;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    return { x: Math.max(R, Math.min(VIEW_W - R, pt.x)), y: Math.max(R, Math.min(VIEW_H - R, pt.y)) };
  };

  const pathSet = useMemo(() => new Set(p.pathNodes), [p.pathNodes]);
  const pathEdges = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i + 1 < p.pathNodes.length; i++) {
      const e = edgeBetween(p.graph, p.pathNodes[i], p.pathNodes[i + 1]);
      if (e) ids.add(e.id);
    }
    return ids;
  }, [p.graph, p.pathNodes]);

  const treeEdges = useMemo(() => {
    const ids = new Set<string>();
    if (!p.step) return ids;
    for (const [v, parent] of Object.entries(p.step.prev)) {
      if (!parent) continue;
      const e = edgeBetween(p.graph, parent, v);
      if (e) ids.add(e.id);
    }
    return ids;
  }, [p.graph, p.step]);

  const visited = useMemo(() => new Set(p.step?.visited ?? []), [p.step]);
  const frontier = useMemo(() => new Set(p.step?.frontier ?? []), [p.step]);

  const onBackground = (ev: PointerEvent<SVGRectElement>) => {
    if (p.tool === 'vertex') {
      const { x, y } = toLocal(ev);
      p.onAddNode(Math.round(x), Math.round(y));
      return;
    }
    if (p.tool === 'select') {
      (ev.currentTarget as SVGRectElement).setPointerCapture(ev.pointerId);
      setPan({ px: ev.clientX, py: ev.clientY, vx: view.x, vy: view.y, moved: false });
      return;
    }
    setPending(null);
    p.onSelect(null);
  };

  const onNodeDown = (ev: PointerEvent<SVGGElement>, id: string) => {
    ev.stopPropagation();
    if (p.tool === 'select') {
      (ev.currentTarget as SVGGElement).setPointerCapture(ev.pointerId);
      setDrag({ id, moved: false });
      p.onSelect({ kind: 'node', id });
    } else if (p.tool === 'edge') {
      if (!pending) setPending(id);
      else {
        p.onAddEdge(pending, id);
        setPending(null);
      }
    } else if (p.tool === 'delete') p.onDelete({ kind: 'node', id });
    else if (p.tool === 'source') p.onSetSource(id);
    else if (p.tool === 'target') p.onSetTarget(id);
  };

  const onMove = (ev: PointerEvent<SVGSVGElement>) => {
    if (pan) {
      const rect = svgRef.current?.getBoundingClientRect();
      const scale = rect && rect.width > 0 ? view.w / rect.width : 1;
      const dx = (ev.clientX - pan.px) * scale;
      const dy = (ev.clientY - pan.py) * scale;
      if (!pan.moved && Math.abs(ev.clientX - pan.px) + Math.abs(ev.clientY - pan.py) < 4) return;
      setView((v) => clampView({ ...v, x: pan.vx - dx, y: pan.vy - dy }));
      if (!pan.moved) setPan({ ...pan, moved: true });
      return;
    }
    if (!drag) return;
    const { x, y } = toLocal(ev);
    p.onMoveNode(drag.id, Math.round(x), Math.round(y));
    if (!drag.moved) setDrag({ ...drag, moved: true });
  };

  const nodeKey = (ev: KeyboardEvent<SVGGElement>, id: string) => {
    const n = p.graph.nodes.find((x) => x.id === id);
    if (!n) return;
    const step = ev.shiftKey ? 30 : 10;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[ev.key] && p.tool === 'select') {
      ev.preventDefault();
      const [dx, dy] = moves[ev.key];
      p.onMoveNode(id, Math.max(R, Math.min(VIEW_W - R, n.x + dx)), Math.max(R, Math.min(VIEW_H - R, n.y + dy)));
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      if (p.tool === 'edge') {
        if (!pending) setPending(id);
        else {
          p.onAddEdge(pending, id);
          setPending(null);
        }
      } else if (p.tool === 'delete') p.onDelete({ kind: 'node', id });
      else if (p.tool === 'source') p.onSetSource(id);
      else if (p.tool === 'target') p.onSetTarget(id);
      else p.onSelect({ kind: 'node', id });
    } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && p.tool === 'select') {
      p.onDelete({ kind: 'node', id });
    }
  };

  const cursor = p.tool === 'vertex' ? 'copy' : p.tool === 'delete' ? 'not-allowed' : 'default';

  return (
    <div className="stage-canvas">
    <svg
      ref={svgRef}
      className="canvas"
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      role="group"
      aria-label={`Área do grafo com ${p.graph.nodes.length} vértices e ${p.graph.edges.length} arestas`}
      onPointerMove={onMove}
      onPointerUp={() => {
        if (pan && !pan.moved) p.onSelect(pan.sel ?? null);
        setPan(null);
        setDrag(null);
      }}
      onPointerCancel={() => {
        setPan(null);
        setDrag(null);
      }}
      style={{ cursor }}
      data-testid="canvas"
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
        </marker>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--grid)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#grid)" onPointerDown={onBackground} data-testid="canvas-bg" />

      {p.graph.edges.map((e) => {
        const g = geom.get(e.id);
        if (!g) return null;
        const examined = p.step?.edge === e.id;
        const cls = ['edge', pathEdges.has(e.id) ? 'on-path' : '', examined ? 'examined' : '', treeEdges.has(e.id) ? 'tree' : '', e.weight < 0 ? 'negative' : '', p.selected?.kind === 'edge' && p.selected.id === e.id ? 'selected' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <g key={e.id} className={cls}>
            <path d={g.d} className="edge-line" markerEnd={p.graph.directed ? 'url(#arrow)' : undefined} />
            <path
              d={g.d}
              className="edge-hit"
              onPointerDown={(ev) => {
                ev.stopPropagation();
                if (p.tool === 'delete') {
                  p.onDelete({ kind: 'edge', id: e.id });
                  return;
                }
                if (p.tool === 'select') {
                  // clique seleciona a aresta; arraste desloca a visão, como no fundo
                  (ev.currentTarget as SVGPathElement).setPointerCapture(ev.pointerId);
                  setPan({ px: ev.clientX, py: ev.clientY, vx: view.x, vy: view.y, moved: false, sel: { kind: 'edge', id: e.id } });
                  return;
                }
                p.onSelect({ kind: 'edge', id: e.id });
              }}
            />
            {!dense && (
            <g transform={`translate(${g.lx} ${g.ly})`} className="edge-label" pointerEvents="none">
              <rect x="-24" y="-11" width="48" height="22" rx="6" />
              <text textAnchor="middle" dominantBaseline="central">
                {String(Number.isInteger(e.weight) ? e.weight : Number(e.weight.toFixed(2)))}
              </text>
              <title>{formatWeight(e.weight, p.graph.metric)}</title>
            </g>
            )}
            {dense && <title>{formatWeight(e.weight, p.graph.metric)}</title>}
          </g>
        );
      })}

      {p.graph.nodes.map((n) => {
        const cls = [
          'node',
          visited.has(n.id) ? 'visited' : '',
          frontier.has(n.id) ? 'frontier' : '',
          p.step?.node === n.id ? 'current' : '',
          pathSet.has(n.id) ? 'on-path' : '',
          p.source === n.id ? 'is-source' : '',
          p.target === n.id ? 'is-target' : '',
          p.selected?.kind === 'node' && p.selected.id === n.id ? 'selected' : '',
          pending === n.id ? 'pending' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const role = p.source === n.id ? ' (origem)' : p.target === n.id ? ' (destino)' : '';
        const d = p.step?.dist[n.id];
        return (
          <g
            key={n.id}
            className={cls}
            transform={`translate(${n.x} ${n.y})`}
            tabIndex={0}
            role="button"
            aria-label={`Vértice ${n.label}${role}${p.showDist && d !== undefined ? `, custo ${Number.isInteger(d) ? d : Number(d.toFixed(1))}` : ''}`}
            data-node={n.id}
            onPointerDown={(ev) => onNodeDown(ev, n.id)}
            onKeyDown={(ev) => nodeKey(ev, n.id)}
          >
            <circle r={R + 5} className="halo" />
            <circle r={R} className="body" />
            {!dense && (
              <text textAnchor="middle" dominantBaseline="central" className="node-label">
                {n.label.slice(0, 4)}
              </text>
            )}
          </g>
        );
      })}
      <g aria-hidden="true" pointerEvents="none">
        {p.graph.nodes.map((n) => {
          const d = p.step?.dist[n.id];
          return (
            <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
              {p.source === n.id && <text y={R + 17} textAnchor="middle" className="tag">origem</text>}
              {p.target === n.id && <text y={R + 17} textAnchor="middle" className="tag">destino</text>}
              {p.showDist && !dense && d !== undefined && (
                <text y={-R - 9} textAnchor="middle" className="dist">
                  {String(Number.isInteger(d) ? d : Number(d.toFixed(1)))}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {p.graph.nodes.length === 0 && (
        <text x={VIEW_W / 2} y={VIEW_H / 2} textAnchor="middle" className="empty-hint">
          Grafo vazio. Escolha a ferramenta Vértice e clique aqui, ou carregue um cenário.
        </text>
      )}
    </svg>
    <div className="zoombar" role="group" aria-label="Zoom do grafo">
      <button type="button" className="btn zoom" onClick={() => zoom(1 / 1.4)} aria-label="Aproximar (+)" data-testid="zoom-in">+</button>
      <button type="button" className="btn zoom" onClick={() => zoom(1.4)} aria-label="Afastar (−)" data-testid="zoom-out">−</button>
      <button type="button" className="btn zoom" onClick={resetView} aria-label="Ajustar o grafo à tela" data-testid="zoom-reset">Ajustar</button>
    </div>
    </div>
  );
}
