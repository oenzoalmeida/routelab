import { useState } from 'react';
import { ALGORITHMS, compareAll } from '../algorithms';
import type { Graph, RunResult } from '../algorithms';
import { pickEndpoints, randomGraph } from '../algorithms/generators';
import { ALGO_NAME, CATEGORY_LABEL, formatWeight } from '../lib/text';

interface Props {
  graph: Graph;
  source: string | null;
  target: string | null;
  heuristic: 'euclidean' | 'none';
}

const fmtMs = (v: number) => (v < 0.01 ? '< 0,01' : v.toFixed(v < 1 ? 3 : 2).replace('.', ','));

function Table({ rows, graph }: { rows: RunResult[]; graph: Graph }) {
  const optimal = rows
    .filter((r) => r.found && r.guaranteesOptimal && !r.error)
    .map((r) => r.cost as number);
  const best = optimal.length ? Math.min(...optimal) : null;
  const maxMs = Math.max(0.0001, ...rows.map((r) => r.stats.timeMs));
  const maxExp = Math.max(1, ...rows.map((r) => r.stats.expanded));
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabela comparativa, role para ver todas as colunas">
      <table className="compare">
        <thead>
          <tr>
            <th scope="col">Algoritmo</th>
            <th scope="col">Tipo</th>
            <th scope="col">Resultado</th>
            <th scope="col">Custo</th>
            <th scope="col">Arestas</th>
            <th scope="col">Garantia</th>
            <th scope="col">Expandidos</th>
            <th scope="col">Passagens</th>
            <th scope="col">Arestas examinadas</th>
            <th scope="col">Relaxamentos</th>
            <th scope="col">Fronteira máx.</th>
            <th scope="col">Tempo (ms)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const info = ALGORITHMS.find((a) => a.id === r.algorithm)!;
            let result = 'Caminho';
            if (r.error === 'negative-weight') result = 'Recusado: peso negativo';
            else if (r.negativeCycle && !r.found) result = 'Ciclo negativo';
            else if (!r.found) result = 'Sem caminho';
            const extra = r.found && best !== null && (r.cost as number) > best + 1e-9 ? ` (+${formatWeight((r.cost as number) - best, graph.metric)} sobre o mínimo)` : '';
            return (
              <tr key={r.algorithm} data-algo={r.algorithm}>
                <th scope="row">{ALGO_NAME[r.algorithm]}</th>
                <td>{CATEGORY_LABEL[info.category]}</td>
                <td>{result}</td>
                <td>{r.found ? `${formatWeight(r.cost as number, graph.metric)}${extra}` : '-'}</td>
                <td>{r.found ? r.hops : '-'}</td>
                <td>{r.error || (r.negativeCycle && !r.found) ? 'n/a' : r.found && !r.guaranteesOptimal ? 'Nenhuma sobre o custo' : 'Custo mínimo'}</td>
                <td>
                  {r.algorithm === 'bellman-ford' ? 'n/a' : r.stats.expanded}
                  {r.algorithm !== 'bellman-ford' && (
                    <span className="bar" aria-hidden="true"><i style={{ width: `${(r.stats.expanded / maxExp) * 100}%` }} /></span>
                  )}
                </td>
                <td>{r.stats.passes ?? '-'}</td>
                <td>{r.stats.edgesExamined}</td>
                <td>{r.stats.relaxations}</td>
                <td>{r.stats.maxFrontier}</td>
                <td>
                  {fmtMs(r.stats.timeMs)}
                  <span className="bar time" aria-hidden="true"><i style={{ width: `${(r.stats.timeMs / maxMs) * 100}%` }} /></span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Compare({ graph, source, target, heuristic }: Props) {
  const [rows, setRows] = useState<RunResult[] | null>(null);
  const [bench, setBench] = useState<{ size: number; edges: number; rows: RunResult[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const ready = source && target && graph.nodes.length > 0;

  const runCompare = () => {
    if (!source || !target) return;
    setRows(compareAll(graph, source, target, { heuristic, repeats: 7 }));
  };

  const runBench = () => {
    setBusy(true);
    setBench([]);
    // Cada tamanho roda em um ciclo separado do temporizador, para a interface não ficar presa durante a medição.
    const sizes = [100, 500, 2000, 5000];
    const out: { size: number; edges: number; rows: RunResult[] }[] = [];
    const stepBench = (i: number) => {
      if (i >= sizes.length) {
        setBusy(false);
        return;
      }
      window.setTimeout(() => {
        const size = sizes[i];
        const g = randomGraph({ nodes: size, edges: size * 4, directed: true, seed: 2027 + size, minWeight: 1, maxWeight: 50 });
        const ends = pickEndpoints(g);
        out.push({ size, edges: g.edges.length, rows: compareAll(g, ends.source, ends.target, { heuristic: 'euclidean', repeats: 5 }) });
        setBench([...out]);
        stepBench(i + 1);
      }, 30);
    };
    stepBench(0);
  };

  return (
    <section className="panel wide" aria-labelledby="cmp-title">
      <h2 id="cmp-title">Comparação de caminhos e desempenho</h2>
      <p className="muted">
        Executa os cinco algoritmos no grafo atual, da origem ao destino escolhidos. O tempo é a mediana de 7 execuções sem gravação de passos, após 1 de aquecimento. Os contadores são exatos e não dependem da máquina.
      </p>
      <div className="row">
        <button className="btn primary" onClick={runCompare} disabled={!ready} data-testid="compare-run">
          Comparar no grafo atual
        </button>
        {!ready && <span className="muted">Defina origem e destino na aba Laboratório.</span>}
      </div>
      {rows && (
        <>
          <Table rows={rows} graph={graph} />
          <ul className="notes">
            <li>O Bellman-Ford não expande vértices um a um: seu trabalho é medido em passagens completas de relaxamento, na coluna Passagens.</li>
            <li>BFS minimiza o número de arestas. Seu custo pode ser maior que o mínimo.</li>
            <li>DFS devolve o primeiro caminho que encontra. Não há garantia sobre custo nem sobre o número de arestas.</li>
            <li>Dijkstra e A* exigem pesos não negativos. Com peso negativo a execução é recusada, não devolvida com resultado errado.</li>
            <li>Bellman-Ford aceita pesos negativos e informa ciclo negativo alcançável. Num grafo não direcionado, uma única aresta negativa já forma um ciclo negativo.</li>
          </ul>
        </>
      )}

      <h3>Medição em grafos aleatórios</h3>
      <p className="muted">
        Grafos direcionados gerados com semente fixa, 4 arestas por vértice, pesos inteiros de 1 a 50, origem e destino escolhidos entre os 50 primeiros vértices como o par alcançável com mais arestas entre si. Útil para ver o custo de crescer, não como benchmark absoluto.
      </p>
      <div className="row">
        <button className="btn" onClick={runBench} disabled={busy} data-testid="bench-run">
          {busy ? 'Medindo...' : 'Medir 100, 500, 2.000 e 5.000 vértices'}
        </button>
      </div>
      {bench.map((b) => (
        <div key={b.size}>
          <h4>
            {b.size.toLocaleString('pt-BR')} vértices, {b.edges.toLocaleString('pt-BR')} arestas
          </h4>
          <Table rows={b.rows} graph={{ ...graph, metric: 'cost' }} />
        </div>
      ))}
    </section>
  );
}
