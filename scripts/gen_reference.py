"""Gera tests/fixtures/networkx-reference.json com resultados calculados pelo NetworkX.

Uso: pip install networkx && python scripts/gen_reference.py
O NetworkX é a referência independente: nenhum código do RouteLab é usado aqui.
"""
import json
import random
from pathlib import Path

import networkx as nx


def build(case_seed, n, m, directed, lo, hi):
    rnd = random.Random(case_seed)
    nodes = [f"n{i}" for i in range(n)]
    seen = set()
    edges = []
    guard = m * 20 + 100
    while len(edges) < m and guard > 0:
        guard -= 1
        a, b = rnd.randrange(n), rnd.randrange(n)
        if a == b:
            continue
        key = (a, b) if directed else (min(a, b), max(a, b))
        if key in seen:
            continue
        seen.add(key)
        edges.append({"id": f"e{len(edges)}", "from": nodes[a], "to": nodes[b], "weight": rnd.randint(lo, hi)})
    return nodes, edges


def reference(nodes, edges, directed):
    g = nx.DiGraph() if directed else nx.Graph()
    g.add_nodes_from(nodes)
    for e in edges:
        g.add_edge(e["from"], e["to"], weight=e["weight"])
    source = nodes[0]
    out = {"source": source, "hops": {}, "dist": {}, "negativeCycle": False, "cycleAffected": []}
    out["hops"] = {k: v for k, v in nx.single_source_shortest_path_length(g, source).items()}
    has_negative = any(e["weight"] < 0 for e in edges)
    if has_negative and not directed:
        out["negativeCycle"] = True
    elif has_negative:
        try:
            out["dist"] = dict(nx.single_source_bellman_ford_path_length(g, source))
        except nx.NetworkXUnbounded:
            out["negativeCycle"] = True
    else:
        out["dist"] = dict(nx.single_source_dijkstra_path_length(g, source))
    if out["negativeCycle"]:
        dg = g.to_directed() if not directed else g
        # vértices alcançáveis a partir de algum ciclo negativo alcançável da origem
        reach = nx.descendants(dg, source) | {source}
        affected = set()
        for comp in nx.strongly_connected_components(dg.subgraph(reach)):
            sub = dg.subgraph(comp).copy()
            if len(comp) > 0 and nx.negative_edge_cycle(sub, weight="weight"):
                for c in comp:
                    affected |= nx.descendants(dg, c) | {c}
        out["cycleAffected"] = sorted(affected)
        out["dist"] = {}
        # distâncias dos vértices não afetados: Bellman-Ford sobre o subgrafo sem os afetados
        safe = [v for v in reach if v not in affected]
        sg = dg.subgraph(safe + [source]).copy() if source not in affected else None
        if sg is not None:
            out["dist"] = dict(nx.single_source_bellman_ford_path_length(sg, source))
    return out


cases = []
specs = []
seed = 100
# pequenos, médios e grandes; direcionados e não; com folga de pesos
for n, m in [(2, 1), (5, 4), (6, 12), (10, 9), (10, 25), (15, 40), (25, 30), (25, 90), (60, 120), (120, 400), (300, 900)]:
    for directed in (False, True):
        specs.append((n, m, directed, 1, 20))
# desconexos
for n in (12, 30):
    specs.append((n, n // 3, False, 1, 9))
    specs.append((n, n // 3, True, 1, 9))
# pesos negativos em grafos direcionados (há casos com e sem ciclo negativo)
for n, m in [(6, 9), (8, 14), (12, 22), (20, 40), (30, 70)]:
    for k in range(4):
        specs.append((n, m, True, -3, 12))
# negativos em grafos não direcionados (sempre ciclo negativo)
specs.append((8, 12, False, -4, 9))
for spec in specs:
    seed += 1
    n, m, directed, lo, hi = spec
    nodes, edges = build(seed, n, m, directed, lo, hi)
    ref = reference(nodes, edges, directed)
    cases.append({"seed": seed, "directed": directed, "nodes": nodes, "edges": edges, "reference": ref})

path = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "networkx-reference.json"
path.write_text(json.dumps({"generator": "networkx " + nx.__version__, "cases": cases}))
print(len(cases), "casos", path)
