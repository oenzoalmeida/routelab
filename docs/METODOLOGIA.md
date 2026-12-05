# Metodologia e resultados

## O que foi validado e como

### 1. Correção contra referências independentes

Nenhum teste de correção usa o código do RouteLab para calcular a resposta esperada.

| Referência | O que confere | Escala |
|---|---|---|
| NetworkX 3.4.2 (`scripts/gen_reference.py`, fixtures em `tests/fixtures/networkx-reference.json`) | Número mínimo de arestas (BFS), alcançabilidade (DFS), menor custo (Dijkstra, A*, Bellman-Ford), detecção de ciclo negativo e conjunto de vértices afetados por ele | 47 grafos: de 2 a 300 vértices, direcionados e não, desconexos, com pesos negativos sem ciclo, com ciclo negativo, todos os pares origem n0 e destino |
| Floyd-Warshall escrito nos testes (`tests/reference.ts`) | Custo mínimo de n0 a todos os vértices; presença de ciclo negativo alcançável | 300 grafos aleatórios de pesos reais, 400 de pesos negativos sem ciclo, 400 com ciclo |
| Enumeração exaustiva de caminhos simples (`tests/reference.ts`) | Custo mínimo e menor número de arestas | 200 grafos de até 7 vértices |

Também se verifica, para cada resultado, que o caminho existe no grafo, não repete vértices e que o custo informado bate com a soma das arestas.

### 2. Tipos de grafo exercitados

Pequenos (2 a 7 vértices), médios (10 a 120), grandes (300, 5.000 e 20.000 vértices), desconexos, direcionados, não direcionados, cíclicos, ponderados com pesos inteiros e reais, com peso zero, com arestas paralelas, com laços, com pesos negativos, com ciclo negativo alcançável e inalcançável, grade com obstáculos e um caminho de 50.000 vértices (para a DFS iterativa).

### 3. Os textos dos cenários são verificados

Cada afirmação da frase "O que observar" tem teste (`tests/scenarios.test.ts`): por exemplo, que a BFS custa 100 e os demais 40 no cenário Atalho caro, que Bellman-Ford dá 7 no cenário de peso negativo e que o ciclo negativo é composto por A, B, C e D.

### 4. Teste dos testes

Quatro mutações no código foram introduzidas uma a uma e todas derrubaram a suíte: inverter a comparação do relaxamento no Dijkstra, inflar a heurística do A* (tornando-a inadmissível), reduzir em uma as passagens do Bellman-Ford e desligar a marcação de visitados na BFS.

### 5. Interface, acessibilidade, segurança e responsividade (Playwright, Chromium)

32 testes de ponta a ponta sobre a build de produção:

- Fluxos: executar cada algoritmo, controles de passo, criação e edição de vértices e arestas (mouse, formulário e teclado), arrastar, exportar e reimportar, comparação, medição em grafos aleatórios.
- Acessibilidade: axe-core com as regras WCAG 2.0 A e AA e 2.1 A e AA nas três abas, sem violações. Fluxo principal só com teclado. Vértices com nome acessível.
- Responsividade: 320x700, 390x844, 768x1024, 1280x800 e 1920x1080 sem rolagem horizontal, alvos de toque com pelo menos 44 px nos controles principais. Tabelas largas rolam dentro do próprio contêiner.
- Segurança: a build é servida com os cabeçalhos do `vercel.json` e o teste falha se houver violação de CSP ou requisição a outro domínio. Importação malformada é recusada com mensagem e sem alterar o grafo. Rótulo com HTML não executa.
- Privacidade: nenhum cookie, `localStorage` ou `sessionStorage`.
- Desempenho percebido: carga inicial abaixo de 4 s e execução em grafo de 500 vértices abaixo de 3 s (cada um desses testes inteiros levou em torno de 0,3 s no ambiente de teste).

## Resultados da última execução

| Verificação | Resultado |
|---|---|
| `npm run lint` | sem erros nem avisos |
| `npm run typecheck` | sem erros |
| `npm test` (Vitest) | 4 arquivos, 49 testes passando |
| `npm run e2e` (Playwright) | 32 testes passando |
| `npm run build` | 224 KB em `dist`, sem recursos externos |
| `npm audit` | 0 vulnerabilidades |

## Desempenho medido

Gerado por `npx vite-node scripts/benchmark.ts`. Grafos aleatórios direcionados com semente fixa, 4 arestas por vértice, pesos inteiros de 1 a 50. Origem e destino são o par, entre os 50 primeiros vértices como origem, com mais arestas entre si. Tempo é a mediana de 9 execuções (3 no maior grafo), em Node 22 no ambiente de teste. Os contadores são exatos e reproduzíveis. Os tempos variam entre máquinas.

#### Aleatório direcionado, 100 vértices

Grafo: 100 vértices, 400 arestas, direcionado.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |
|---|---|---|---|---|---|---|---|
| BFS | sim | 187 | 7 | 95 | 373 | 0 | 0.090 |
| DFS | sim | 2029 | 67 | 80 | 149 | 0 | 0.047 |
| Dijkstra | sim | 135 | 7 | 96 | 374 | 124 | 0.319 |
| A* | sim | 135 | 7 | 96 | 374 | 123 | 0.406 |
| Bellman-Ford | sim | 135 | 7 | 7 | 2209 | 225 | 0.363 |

#### Aleatório direcionado, 500 vértices

Grafo: 500 vértices, 2000 arestas, direcionado.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |
|---|---|---|---|---|---|---|---|
| BFS | sim | 232 | 9 | 488 | 1955 | 0 | 0.203 |
| DFS | sim | 6465 | 278 | 417 | 880 | 0 | 0.268 |
| Dijkstra | sim | 187 | 9 | 494 | 1968 | 649 | 0.433 |
| A* | sim | 187 | 9 | 494 | 1968 | 647 | 1.089 |
| Bellman-Ford | sim | 187 | 9 | 9 | 14568 | 1366 | 0.898 |

#### Aleatório direcionado, 2000 vértices

Grafo: 2000 vértices, 8000 arestas, direcionado.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |
|---|---|---|---|---|---|---|---|
| BFS | sim | 288 | 13 | 1949 | 7793 | 0 | 1.023 |
| DFS | sim | 13793 | 543 | 1912 | 6089 | 0 | 0.818 |
| Dijkstra | sim | 257 | 18 | 1949 | 7790 | 2507 | 1.852 |
| A* | sim | 257 | 18 | 1949 | 7790 | 2505 | 3.654 |
| Bellman-Ford | sim | 257 | 18 | 10 | 63918 | 5289 | 5.348 |

#### Aleatório direcionado, 5000 vértices

Grafo: 5000 vértices, 20000 arestas, direcionado.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |
|---|---|---|---|---|---|---|---|
| BFS | sim | 309 | 11 | 4877 | 19476 | 0 | 5.849 |
| DFS | sim | 47735 | 1889 | 4630 | 13116 | 0 | 2.926 |
| Dijkstra | sim | 197 | 12 | 4816 | 19232 | 6321 | 8.700 |
| A* | sim | 197 | 12 | 4807 | 19187 | 6305 | 11.766 |
| Bellman-Ford | sim | 197 | 12 | 11 | 169943 | 16056 | 15.626 |

#### Aleatório direcionado, 20000 vértices

Grafo: 20000 vértices, 80000 arestas, direcionado.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |
|---|---|---|---|---|---|---|---|
| BFS | sim | 371 | 13 | 19572 | 78291 | 0 | 28.443 |
| DFS | sim | 235211 | 9222 | 17915 | 45733 | 0 | 28.891 |
| Dijkstra | sim | 269 | 18 | 19573 | 78295 | 25452 | 48.203 |
| A* | sim | 269 | 18 | 19573 | 78295 | 25459 | 94.038 |
| Bellman-Ford | sim | 269 | 18 | 13 | 829979 | 66263 | 118.254 |

#### Grade 100 x 100 com 20% de obstáculos (A* se beneficia da heurística)

Grafo: 7997 vértices, 12652 arestas, não direcionado.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Examinadas | Relaxamentos | Tempo mediano (ms) |
|---|---|---|---|---|---|---|---|
| BFS | sim | 1980 | 198 | 7974 | 25291 | 0 | 4.860 |
| DFS | sim | 61340 | 6134 | 7288 | 16026 | 0 | 4.648 |
| Dijkstra | sim | 1980 | 198 | 7976 | 25294 | 7975 | 7.677 |
| A* | sim | 1980 | 198 | 7549 | 24019 | 7627 | 12.642 |
| Bellman-Ford | sim | 1980 | 198 | 15 | 351220 | 7975 | 28.725 |

### Leitura dos números

- Quando o grafo é pequeno, todos terminam em menos de 1 ms. O tempo só separa os algoritmos de milhares de vértices em diante.
- O Bellman-Ford examina de 6 a 11 vezes mais arestas que o Dijkstra e leva de 1 a 3 vezes o tempo dele nos grafos de 100 a 20.000 vértices. O custo mínimo é o mesmo.
- A BFS acha caminhos com número de arestas igual ou menor que o do Dijkstra (11 contra 12 no grafo de 5.000 vértices), mas o custo fica de 12% a 57% acima do mínimo. A DFS devolve caminhos com dezenas a milhares de arestas e custo muito acima do mínimo (por exemplo 235.211 contra 269 no maior grafo).
- O A* não ajudou nos grafos aleatórios. As coordenadas são sorteadas sem relação com os pesos, a escala da heurística fica perto de zero e o A* paga o cálculo da heurística sem podar nada. Na grade 100 x 100, onde peso e geometria coincidem, ele expandiu 7.549 vértices contra 7.976 do Dijkstra, um ganho de 5%, limitado porque o destino fica no canto oposto e os obstáculos forçam desvios. No cenário "Grade com obstáculos" (16 x 10), o ganho foi de 103 contra 127 expansões, 19%.
- Em todos os casos em que há caminho, Dijkstra, A* e Bellman-Ford chegaram ao mesmo custo.

## Limitações observadas

- Os tempos vêm de um ambiente único. Não houve teste em outros navegadores, Safari ou aparelhos físicos. Os E2E rodam só em Chromium.
- A heurística do A* depende da relação entre pesos e desenho. Em grafos arbitrários ela degenera para h = 0, sem perda de correção.
- A medição usa `performance.now()` e a mediana de poucas execuções. É adequada para comparar ordens de grandeza, não para benchmark fino.
- Não há teste de carga nem de rede porque não existe servidor.
- A avaliação de desempenho da página (por exemplo Lighthouse) não foi executada nesta rodada. Os limites de tempo de carga e execução dos E2E são verificações grosseiras.
- A validação "acadêmica" compara com NetworkX e com algoritmos de referência escritos para os testes. Não há prova formal de correção.
