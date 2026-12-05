import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALGORITHMS, runAlgorithm } from './algorithms';
import type { AlgorithmId, Graph, Metric, RunResult } from './algorithms';
import { randomGraph } from './algorithms/generators';
import { exportGraph, importGraph, MAX_NODES } from './algorithms/io';
import { SCENARIOS } from './algorithms/scenarios';
import { usePageTitle } from './hooks/usePageTitle';
import { Compare } from './components/Compare';
import { Docs } from './components/Docs';
import { GraphCanvas, VIEW_H, VIEW_W } from './components/GraphCanvas';
import type { Selection, Tool } from './components/GraphCanvas';
import { ALGO_BLURB, ALGO_NAME, CATEGORY_LABEL, METRIC_LABEL, describeStep, formatWeight, labelOf, resultHeadline } from './lib/text';

const TRACE_LIMIT = 150;
type Tab = 'lab' | 'compare' | 'docs';

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: 'select', label: 'Selecionar', hint: 'Clique para selecionar. Arraste para mover, ou use as setas do teclado sobre o vértice' },
  { id: 'vertex', label: 'Vértice', hint: 'Clique no vazio para criar um vértice' },
  { id: 'edge', label: 'Aresta', hint: 'Clique no vértice de saída e depois no de chegada' },
  { id: 'source', label: 'Origem', hint: 'Clique num vértice para defini-lo como origem' },
  { id: 'target', label: 'Destino', hint: 'Clique num vértice para defini-lo como destino' },
  { id: 'delete', label: 'Excluir', hint: 'Clique num vértice ou aresta para excluir' },
];

const clone = (g: Graph): Graph => JSON.parse(JSON.stringify(g)) as Graph;

function nextLabel(graph: Graph): string {
  const used = new Set(graph.nodes.map((n) => n.label));
  for (let i = 0; i < 26 * 40; i++) {
    const l = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '');
    if (!used.has(l)) return l;
  }
  return `V${graph.nodes.length + 1}`;
}

export function App() {
  const first = SCENARIOS[0];
  const [graph, setGraph] = useState<Graph>(() => clone(first.graph));
  const [source, setSource] = useState<string | null>(first.source);
  const [target, setTarget] = useState<string | null>(first.target);
  const [scenarioId, setScenarioId] = useState(first.id);
  const [algo, setAlgo] = useState<AlgorithmId>('dijkstra');
  const [heuristic, setHeuristic] = useState<'euclidean' | 'none'>('euclidean');
  const [tool, setTool] = useState<Tool>('select');
  const [selected, setSelected] = useState<Selection>(null);
  const [run, setRun] = useState<RunResult | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(600);
  const [tab, setTab] = useState<Tab>('lab');
  const [compact] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches);
  const [notice, setNotice] = useState<string | null>(null);
  usePageTitle(tab === 'lab' ? undefined : tab === 'compare' ? 'Comparação' : 'Teoria e limites');
  const [edgeForm, setEdgeForm] = useState({ from: '', to: '', weight: '1' });
  const [randomSize, setRandomSize] = useState(40);
  const idCounter = useRef(1000);
  const fileRef = useRef<HTMLInputElement>(null);

  const resetRun = useCallback(() => {
    setRun(null);
    setStepIdx(0);
    setPlaying(false);
  }, []);

  const loadGraph = (g: Graph, s: string | null, t: string | null) => {
    setGraph(g);
    setSource(s);
    setTarget(t);
    setSelected(null);
    resetRun();
  };

  const loadScenario = (id: string) => {
    const s = SCENARIOS.find((x) => x.id === id);
    if (!s) return;
    setScenarioId(id);
    loadGraph(clone(s.graph), s.source, s.target);
    setNotice(`Cenário carregado: ${s.name}.`);
  };

  const mutate = (fn: (g: Graph) => Graph) => {
    setGraph((g) => fn(clone(g)));
    resetRun();
  };

  const addNode = (x?: number, y?: number) => {
    const id = `v${++idCounter.current}`;
    mutate((g) => {
      const px = x ?? 120 + Math.round(Math.random() * (VIEW_W - 240));
      const py = y ?? 100 + Math.round(Math.random() * (VIEW_H - 200));
      g.nodes.push({ id, label: nextLabel(g), x: px, y: py });
      return g;
    });
    setSource((s) => s ?? id);
  };

  const addEdge = (from: string, to: string, weight = 1) => {
    if (!Number.isFinite(weight)) {
      setNotice('Informe um peso numérico.');
      return;
    }
    if (graph.edges.some((e) => e.from === from && e.to === to && e.weight === weight)) {
      setNotice('Já existe uma aresta igual entre esses vértices.');
      return;
    }
    const id = `e${++idCounter.current}`;
    mutate((g) => {
      g.edges.push({ id, from, to, weight });
      return g;
    });
    setSelected({ kind: 'edge', id });
    setNotice(from === to ? 'Laço criado.' : `Aresta ${labelOf(graph, from)} para ${labelOf(graph, to)} criada com peso ${weight}.`);
  };

  const remove = (s: NonNullable<Selection>) => {
    mutate((g) => {
      if (s.kind === 'node') {
        g.nodes = g.nodes.filter((n) => n.id !== s.id);
        g.edges = g.edges.filter((e) => e.from !== s.id && e.to !== s.id);
      } else g.edges = g.edges.filter((e) => e.id !== s.id);
      return g;
    });
    if (s.kind === 'node') {
      if (source === s.id) setSource(null);
      if (target === s.id) setTarget(null);
    }
    setSelected(null);
  };

  const moveNode = (id: string, x: number, y: number) => {
    setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }));
    resetRun();
  };

  const execute = () => {
    if (!source || !target) {
      setNotice('Defina origem e destino antes de executar.');
      return;
    }
    const trace = graph.nodes.length <= TRACE_LIMIT;
    const r = runAlgorithm(algo, graph, source, target, { trace, heuristic });
    setRun(r);
    setStepIdx(0);
    setPlaying(trace && r.steps.length > 1 && !r.error);
    if (!trace) {
      setNotice(`Grafo com mais de ${TRACE_LIMIT} vértices: resultado calculado sem animação passo a passo.`);
    } else if (r.stepsTruncated) {
      setNotice('A gravação de passos atingiu o limite de segurança e foi cortada. O resultado final não é afetado.');
    } else if (algo === 'astar' && heuristic === 'euclidean' && r.heuristicScale === 0 && !r.error) {
      setNotice('A escala da heurística é zero neste grafo (há aresta de peso zero ou sem comprimento): o A* rodou com heurística nula, equivalente ao Dijkstra.');
    } else {
      setNotice(null);
    }
  };

  const steps = run?.steps ?? [];
  const lastIdx = Math.max(0, steps.length - 1);
  const atEnd = !run || steps.length === 0 || stepIdx >= lastIdx;
  const step = run && steps.length > 0 ? steps[Math.min(stepIdx, lastIdx)] : null;

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= lastIdx) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStepIdx((i) => Math.min(i + 1, lastIdx)), speed);
    return () => window.clearTimeout(t);
  }, [playing, stepIdx, lastIdx, speed]);

  const pathNodes = useMemo(() => (run && run.found && atEnd ? run.path : []), [run, atEnd]);
  const headline = run ? resultHeadline(run, graph) : null;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    // Limpa o campo para que escolher de novo o mesmo arquivo (já corrigido) dispare a importação.
    if (fileRef.current) fileRef.current.value = '';
    const res = importGraph(text);
    if (!res.ok) {
      setNotice(`Importação recusada: ${res.error}`);
      return;
    }
    setScenarioId('');
    loadGraph(res.graph, res.source, res.target);
    setNotice(`Grafo importado: ${res.graph.nodes.length} vértices e ${res.graph.edges.length} arestas.`);
  };

  const download = () => {
    const blob = new Blob([exportGraph(graph, source ?? undefined, target ?? undefined)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'routelab-grafo.json';
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Grafo exportado como routelab-grafo.json.');
  };

  const makeRandom = () => {
    const n = Math.max(2, Math.min(MAX_NODES, randomSize));
    const g = randomGraph({ nodes: n, edges: Math.round(n * 2.2), directed: graph.directed, seed: Date.now() % 100000, minWeight: 1, maxWeight: 40, width: VIEW_W - 60, height: VIEW_H - 60 });
    g.nodes = g.nodes.map((v, i) => ({ ...v, x: v.x + 30, y: v.y + 30, label: i < 26 ? String.fromCharCode(65 + i) : String(i) }));
    g.metric = graph.metric;
    setScenarioId('');
    loadGraph(g, g.nodes[0].id, g.nodes[n - 1].id);
    setNotice(`Grafo aleatório com ${n} vértices e ${g.edges.length} arestas.${n > TRACE_LIMIT ? ' Sem animação passo a passo neste tamanho.' : ''}`);
  };

  const selNode = selected?.kind === 'node' ? graph.nodes.find((n) => n.id === selected.id) : undefined;
  const selEdge = selected?.kind === 'edge' ? graph.edges.find((e) => e.id === selected.id) : undefined;
  const scenario = SCENARIOS.find((s) => s.id === scenarioId);
  const algoInfo = ALGORITHMS.find((a) => a.id === algo)!;

  return (
    <div className="app">
      <a className="skip" href="#main">Ir para o conteúdo</a>
      <header className="top">
        <div className="brand">
          <svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0d1320" /><path d="M14 46 L28 20 L40 38 L52 16" fill="none" stroke="#ffb020" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="14" cy="46" r="6" fill="#2dd4bf" /><circle cx="28" cy="20" r="5" fill="#e8edf7" /><circle cx="40" cy="38" r="5" fill="#e8edf7" /><circle cx="52" cy="16" r="6" fill="#ffb020" /></svg>
          <div>
            <h1>RouteLab</h1>
            <p>Laboratório de rotas em grafos</p>
          </div>
        </div>
        <nav aria-label="Seções" className="tabs" role="tablist">
          {([['lab', 'Laboratório'], ['compare', 'Comparação'], ['docs', 'Teoria e limites']] as [Tab, string][]).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)} data-testid={`tab-${id}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main id="main" className="main">
        {notice && (
          <div className="notice" role="status" data-testid="notice">
            <span>{notice}</span>
            <button className="link" onClick={() => setNotice(null)} aria-label="Fechar aviso">Fechar</button>
          </div>
        )}

        {tab === 'lab' && (
          <div className="lab">
            <aside className="side" aria-label="Configuração">
              <details className="panel panel-scenario" open={!compact} data-testid="panel-scenario">
                <summary><h2>Cenário</h2></summary>
                <label className="field">
                  <span>Demonstração</span>
                  <select value={scenarioId} onChange={(e) => loadScenario(e.target.value)} data-testid="scenario">
                    <option value="" disabled>Grafo próprio</option>
                    {SCENARIOS.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
                  </select>
                </label>
                {scenario && (
                  <>
                    <p className="muted">{scenario.summary}</p>
                    <p className="lesson"><strong>O que observar:</strong> {scenario.lesson}</p>
                  </>
                )}
              </details>

              <details className="panel panel-graph" open={!compact} data-testid="panel-graph">
                <summary><h2>Grafo</h2></summary>
                <div className="grid2">
                  <label className="field">
                    <span>Tipo</span>
                    <select value={graph.directed ? 'd' : 'u'} onChange={(e) => mutate((g) => ({ ...g, directed: e.target.value === 'd' }))} data-testid="directed">
                      <option value="u">Não direcionado</option>
                      <option value="d">Direcionado</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Peso representa</span>
                    <select value={graph.metric} onChange={(e) => mutate((g) => ({ ...g, metric: e.target.value as Metric }))} data-testid="metric">
                      {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => (<option key={m} value={m}>{METRIC_LABEL[m]}</option>))}
                    </select>
                  </label>
                </div>
                <p className="muted small">{graph.nodes.length} vértices, {graph.edges.length} arestas.</p>
                <div className="grid2">
                  <label className="field">
                    <span>Vértices aleatórios</span>
                    <input type="number" min={2} max={MAX_NODES} value={randomSize} onChange={(e) => setRandomSize(Number(e.target.value))} />
                  </label>
                  <button className="btn" onClick={makeRandom} data-testid="random">Gerar aleatório</button>
                </div>
                <div className="row">
                  <button className="btn" onClick={download} data-testid="export">Exportar JSON</button>
                  <button className="btn" onClick={() => fileRef.current?.click()} data-testid="import">Importar JSON</button>
                  <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Arquivo JSON do grafo" data-testid="import-file" onChange={(e) => void onFile(e.target.files?.[0])} />
                </div>
              </details>

              <details className="panel panel-edit" open={!compact} data-testid="panel-edit">
                <summary><h2>Edição</h2></summary>
                <div className="tools" role="toolbar" aria-label="Ferramentas de edição">
                  {TOOLS.map((t) => (
                    <button key={t.id} className={tool === t.id ? 'tool active' : 'tool'} aria-pressed={tool === t.id} title={t.hint} onClick={() => setTool(t.id)} data-testid={`tool-${t.id}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <p className="muted small" data-testid="tool-hint">{TOOLS.find((t) => t.id === tool)?.hint}.</p>
                <div className="row">
                  <button className="btn" onClick={() => addNode()} data-testid="add-node">Adicionar vértice</button>
                </div>
                <form
                  className="edge-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (edgeForm.from && edgeForm.to) addEdge(edgeForm.from, edgeForm.to, Number(edgeForm.weight));
                  }}
                >
                  <label className="field"><span>De</span>
                    <select value={edgeForm.from} onChange={(e) => setEdgeForm({ ...edgeForm, from: e.target.value })} data-testid="edge-from">
                      <option value="">...</option>
                      {graph.nodes.map((n) => (<option key={n.id} value={n.id}>{n.label}</option>))}
                    </select>
                  </label>
                  <label className="field"><span>Para</span>
                    <select value={edgeForm.to} onChange={(e) => setEdgeForm({ ...edgeForm, to: e.target.value })} data-testid="edge-to">
                      <option value="">...</option>
                      {graph.nodes.map((n) => (<option key={n.id} value={n.id}>{n.label}</option>))}
                    </select>
                  </label>
                  <label className="field"><span>Peso</span>
                    <input type="number" step="any" value={edgeForm.weight} onChange={(e) => setEdgeForm({ ...edgeForm, weight: e.target.value })} data-testid="edge-weight" />
                  </label>
                  <button className="btn" type="submit" disabled={!edgeForm.from || !edgeForm.to} data-testid="add-edge">Criar aresta</button>
                </form>
                {selNode && (
                  <div className="selected" data-testid="selected-node">
                    <h3>Vértice {selNode.label}</h3>
                    <label className="field"><span>Rótulo</span>
                      <input value={selNode.label} maxLength={4} onChange={(e) => mutate((g) => { const n = g.nodes.find((x) => x.id === selNode.id); if (n) n.label = e.target.value; return g; })} />
                    </label>
                    <div className="row">
                      <button className="btn" onClick={() => setSource(selNode.id)}>Definir como origem</button>
                      <button className="btn" onClick={() => setTarget(selNode.id)}>Definir como destino</button>
                      <button className="btn danger" onClick={() => remove({ kind: 'node', id: selNode.id })}>Excluir</button>
                    </div>
                  </div>
                )}
                {selEdge && (
                  <div className="selected" data-testid="selected-edge">
                    <h3>Aresta {labelOf(graph, selEdge.from)}{graph.directed ? ' → ' : ' - '}{labelOf(graph, selEdge.to)}</h3>
                    <label className="field"><span>Peso ({METRIC_LABEL[graph.metric].toLowerCase()})</span>
                      <input type="number" step="any" value={selEdge.weight} data-testid="selected-weight" onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) mutate((g) => { const x = g.edges.find((q) => q.id === selEdge.id); if (x) x.weight = v; return g; }); }} />
                    </label>
                    <div className="row">
                      {graph.directed && (
                        <button className="btn" onClick={() => mutate((g) => { const x = g.edges.find((q) => q.id === selEdge.id); if (x) [x.from, x.to] = [x.to, x.from]; return g; })}>Inverter sentido</button>
                      )}
                      <button className="btn danger" onClick={() => remove({ kind: 'edge', id: selEdge.id })}>Excluir</button>
                    </div>
                  </div>
                )}
              </details>
            </aside>

            <section className="center" aria-label="Visualização">
              <div className="panel stage">
                <div className="legend" aria-hidden="true">
                  <span><i className="dot src" />origem</span>
                  <span><i className="dot dst" />destino</span>
                  <span><i className="dot vis" />fechado</span>
                  <span><i className="dot fro" />fronteira</span>
                  <span><i className="line path" />caminho</span>
                  <span><i className="line neg" />peso negativo</span>
                </div>
                <GraphCanvas
                  graph={graph}
                  source={source}
                  target={target}
                  tool={tool}
                  selected={selected}
                  step={step}
                  pathNodes={pathNodes}
                  showDist
                  onAddNode={(x, y) => addNode(x, y)}
                  onMoveNode={moveNode}
                  onAddEdge={(a, b) => addEdge(a, b, Number(edgeForm.weight) || 1)}
                  onSelect={setSelected}
                  onDelete={remove}
                  onSetSource={setSource}
                  onSetTarget={setTarget}
                />
              </div>

              <div className="panel player" aria-label="Execução passo a passo">
                <div className="row wrap">
                  <label className="field inline"><span>Origem</span>
                    <select value={source ?? ''} onChange={(e) => { setSource(e.target.value || null); resetRun(); }} data-testid="source">
                      <option value="">...</option>
                      {graph.nodes.map((n) => (<option key={n.id} value={n.id}>{n.label}</option>))}
                    </select>
                  </label>
                  <label className="field inline"><span>Destino</span>
                    <select value={target ?? ''} onChange={(e) => { setTarget(e.target.value || null); resetRun(); }} data-testid="target">
                      <option value="">...</option>
                      {graph.nodes.map((n) => (<option key={n.id} value={n.id}>{n.label}</option>))}
                    </select>
                  </label>
                  <button className="btn primary" onClick={execute} data-testid="run">Executar {ALGO_NAME[algo]}</button>
                </div>
                <div className="row wrap controls">
                  <button className="btn" onClick={() => { setStepIdx(0); setPlaying(false); }} disabled={!run || steps.length === 0} data-testid="step-first"><span aria-hidden="true">⏮</span> Início</button>
                  <button className="btn" onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }} disabled={!run || stepIdx === 0} data-testid="step-prev"><span aria-hidden="true">◀</span> Anterior</button>
                  <button className="btn primary" onClick={() => { if (atEnd) setStepIdx(0); setPlaying((p) => !p); }} disabled={!run || steps.length === 0} data-testid="step-play"><span aria-hidden="true">{playing ? '❚❚' : '▶'}</span> {playing ? 'Pausar' : 'Reproduzir'}</button>
                  <button className="btn" onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(lastIdx, i + 1)); }} disabled={!run || atEnd} data-testid="step-next">Próximo <span aria-hidden="true">▶|</span></button>
                  <button className="btn" onClick={() => { setPlaying(false); setStepIdx(lastIdx); }} disabled={!run || atEnd} data-testid="step-last">Fim <span aria-hidden="true">⏭</span></button>
                  <label className="field inline"><span>Velocidade</span>
                    <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} data-testid="speed">
                      <option value={1200}>Lenta</option>
                      <option value={600}>Normal</option>
                      <option value={200}>Rápida</option>
                      <option value={40}>Muito rápida</option>
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Passo {run && steps.length ? stepIdx + 1 : 0} de {steps.length}</span>
                  <input type="range" min={0} max={lastIdx} value={Math.min(stepIdx, lastIdx)} disabled={!run || steps.length === 0} onChange={(e) => { setPlaying(false); setStepIdx(Number(e.target.value)); }} aria-label="Posição na execução" data-testid="step-range" />
                </label>
                <p className="step-text" aria-live="polite" data-testid="step-text">
                  {step ? describeStep(graph, step, algo) : run ? '' : 'Escolha o algoritmo, defina origem e destino e execute.'}
                </p>
              </div>
            </section>

            <aside className="right" aria-label="Algoritmo e resultado">
              <section className="panel algo-panel">
                <h2>Algoritmo</h2>
                {(['search', 'shortest-path'] as const).map((cat) => (
                  <fieldset key={cat} className="algos">
                    <legend>{CATEGORY_LABEL[cat]}</legend>
                    {ALGORITHMS.filter((a) => a.category === cat).map((a) => (
                      <label key={a.id} className={algo === a.id ? 'algo active' : 'algo'}>
                        <input type="radio" name="algo" checked={algo === a.id} onChange={() => { setAlgo(a.id); resetRun(); }} data-testid={`algo-${a.id}`} />
                        <span><strong>{a.name}</strong><small>{ALGO_BLURB[a.id]}</small></span>
                      </label>
                    ))}
                  </fieldset>
                ))}
                {algo === 'astar' && (
                  <label className="field">
                    <span>Heurística</span>
                    <select value={heuristic} onChange={(e) => { setHeuristic(e.target.value as 'euclidean' | 'none'); resetRun(); }} data-testid="heuristic">
                      <option value="euclidean">Distância no plano, escalada</option>
                      <option value="none">Nenhuma (equivale ao Dijkstra)</option>
                    </select>
                  </label>
                )}
                <p className="muted small">Tipo: {CATEGORY_LABEL[algoInfo.category]}.</p>
              </section>

              <section className="panel result" aria-live="polite" data-testid="result">
                <h2>Resultado</h2>
                {!run && <p className="muted">Nenhuma execução ainda.</p>}
                {run && headline && (
                  <>
                    <p className={`headline ${headline.tone}`} data-testid="headline">{headline.text}</p>
                    {run.found && (
                      <>
                        <ol className="path" aria-label="Caminho">
                          {run.path.map((id, i) => (<li key={`${id}-${i}`}>{labelOf(graph, id)}</li>))}
                        </ol>
                        <dl className="kv">
                          <div><dt>Custo total</dt><dd data-testid="cost">{formatWeight(run.cost as number, graph.metric)}</dd></div>
                          <div><dt>Arestas</dt><dd>{run.hops}</dd></div>
                        </dl>
                        <p className="muted small">
                          {run.algorithm === 'bfs' && 'A BFS minimiza o número de arestas, não o custo. O custo mostrado pode não ser o mínimo.'}
                          {run.algorithm === 'dfs' && 'A DFS devolve o primeiro caminho encontrado. Não há garantia de que seja curto ou barato.'}
                          {run.guaranteesOptimal && 'Custo mínimo garantido para este grafo.'}
                        </p>
                      </>
                    )}
                    <h3>Indicadores</h3>
                    <dl className="kv" data-testid="stats">
                      {run.algorithm !== 'bellman-ford' && <div><dt>Vértices expandidos</dt><dd>{run.stats.expanded}</dd></div>}
                      {run.stats.passes !== undefined && <div><dt>Passagens de relaxamento</dt><dd>{run.stats.passes}</dd></div>}
                      <div><dt>Arestas examinadas</dt><dd>{run.stats.edgesExamined}</dd></div>
                      <div><dt>Relaxamentos</dt><dd>{run.stats.relaxations}</dd></div>
                      <div><dt>Fronteira máxima</dt><dd>{run.stats.maxFrontier}</dd></div>
                      <div><dt>Tempo</dt><dd>{run.stats.timeMs < 0.01 ? '< 0,01 ms' : `${run.stats.timeMs.toFixed(2).replace('.', ',')} ms`}</dd></div>
                    </dl>
                    <button className="btn" onClick={() => setTab('compare')}>Comparar todos os algoritmos</button>
                  </>
                )}
              </section>
            </aside>
          </div>
        )}

        {tab === 'compare' && <Compare graph={graph} source={source} target={target} heuristic={heuristic} />}
        {tab === 'docs' && <Docs />}
      </main>
      <footer className="foot">
        RouteLab nasceu do repositório Passaporte Área 51 e preserva o histórico dele. Código aberto, sem servidor, sem coleta de dados.
      </footer>
    </div>
  );
}
