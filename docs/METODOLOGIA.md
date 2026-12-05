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

### 5. Interface, acessibilidade, segurança e responsividade (Playwright)

38 testes de ponta a ponta sobre a build de produção, executados em Chromium, Firefox e WebKit (o motor do Safari) nesta rodada:

- Fluxos: executar cada algoritmo, controles de passo, criação e edição de vértices e arestas (mouse, formulário e teclado), arrastar vértice, deslocar a visão pelo fundo ou por cima de uma aresta, zoom pelos botões e reenquadramento, exportar e reimportar, comparação, medição em grafos aleatórios.
- Acessibilidade: axe-core com as regras WCAG 2.0 A e AA e 2.1 A e AA nas três abas, sem violações. Fluxo principal só com teclado. Vértices com nome acessível e papel de botão.
- Responsividade: 320x700, 390x844, 768x1024, 1280x800 e 1920x1080 sem rolagem horizontal, alvos de toque com pelo menos 44 px nos controles principais. Em telas de até 900 px a ordem passa a ser algoritmo, grafo, execução e resultado, com os painéis de cenário, grafo e edição recolhidos. Tabelas largas rolam dentro do próprio contêiner.
- Segurança: a build é servida com os cabeçalhos do `vercel.json` e o teste falha se houver violação de CSP ou requisição a outro domínio. Importação malformada é recusada com mensagem e sem alterar o grafo. Rótulo com HTML não executa.
- Privacidade: nenhum cookie, `localStorage` ou `sessionStorage`.
- Desempenho percebido: carga inicial abaixo de 4 s e execução em grafo de 500 vértices abaixo de 3 s (cada um desses testes inteiros levou em torno de 1 s no ambiente de teste).

## Resultados da última execução

| Verificação | Resultado |
|---|---|
| `npm run lint` | sem erros nem avisos |
| `npm run typecheck` | sem erros |
| `npm test` (Vitest) | 5 arquivos, 71 testes passando |
| `npm run e2e` (Playwright) | 38 testes passando em Chromium, Firefox e WebKit |
| `npm run build` | 224 KB em `dist`, sem recursos externos |
| `npm audit` | 0 vulnerabilidades |

## Desempenho medido

Gerado por `npx vite-node scripts/benchmark.ts`. Grafos aleatórios direcionados com semente fixa, 4 arestas por vértice, pesos inteiros de 1 a 50. Origem e destino são o par, entre os 50 primeiros vértices como origem, com mais arestas entre si.

Metodologia: cada algoritmo faz 3 execuções de aquecimento, descartadas, antes das cronometradas (15 repetições, 5 no grafo de 20.000 vértices). O relógio é o `performance.now`, com resolução da ordem de microssegundos no Node 22; em navegadores ela pode ser mais grossa por mitigações de temporização. Cada célula traz a mediana e o intervalo mínimo-máximo, para a variabilidade ficar visível. Os contadores são exatos e reproduzíveis; os tempos variam entre máquinas e entre execuções, então valem as ordens de grandeza.

#### Aleatório direcionado, 100 vértices

Grafo: 100 vértices, 400 arestas, direcionado, 15 repetições após 3 de aquecimento.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |
|---|---|---|---|---|---|---|---|---|
| BFS | sim | 187 | 7 | 95 | - | 373 | 0 | 0.080 (0.077-0.122) |
| DFS | sim | 2029 | 67 | 80 | - | 149 | 0 | 0.059 (0.056-0.441) |
| Dijkstra | sim | 135 | 7 | 96 | - | 374 | 124 | 0.215 (0.171-3.829) |
| A* | sim | 135 | 7 | 96 | - | 374 | 123 | 0.296 (0.218-2.048) |
| Bellman-Ford | sim | 135 | 7 | n/a | 7 | 2209 | 225 | 0.358 (0.349-6.760) |

### Aleatório direcionado, 500 vértices

Grafo: 500 vértices, 2000 arestas, direcionado, 15 repetições após 3 de aquecimento.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |
|---|---|---|---|---|---|---|---|---|
| BFS | sim | 232 | 9 | 488 | - | 1955 | 0 | 0.414 (0.194-0.483) |
| DFS | sim | 6465 | 278 | 417 | - | 880 | 0 | 0.247 (0.100-0.339) |
| Dijkstra | sim | 187 | 9 | 494 | - | 1968 | 649 | 0.329 (0.320-0.918) |
| A* | sim | 187 | 9 | 494 | - | 1968 | 647 | 0.833 (0.529-1.130) |
| Bellman-Ford | sim | 187 | 9 | n/a | 9 | 14568 | 1366 | 0.878 (0.808-1.329) |

### Aleatório direcionado, 2000 vértices

Grafo: 2000 vértices, 8000 arestas, direcionado, 15 repetições após 3 de aquecimento.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |
|---|---|---|---|---|---|---|---|---|
| BFS | sim | 288 | 13 | 1949 | - | 7793 | 0 | 1.280 (1.134-3.271) |
| DFS | sim | 13793 | 543 | 1912 | - | 6089 | 0 | 1.028 (0.972-1.544) |
| Dijkstra | sim | 257 | 18 | 1949 | - | 7790 | 2507 | 2.274 (2.111-2.941) |
| A* | sim | 257 | 18 | 1949 | - | 7790 | 2505 | 3.449 (3.308-16.539) |
| Bellman-Ford | sim | 257 | 18 | n/a | 10 | 63918 | 5289 | 5.772 (5.652-6.930) |

### Aleatório direcionado, 5000 vértices

Grafo: 5000 vértices, 20000 arestas, direcionado, 15 repetições após 3 de aquecimento.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |
|---|---|---|---|---|---|---|---|---|
| BFS | sim | 309 | 11 | 4877 | - | 19476 | 0 | 5.890 (4.848-21.148) |
| DFS | sim | 47735 | 1889 | 4630 | - | 13116 | 0 | 3.801 (3.636-5.638) |
| Dijkstra | sim | 197 | 12 | 4816 | - | 19232 | 6321 | 9.347 (8.570-15.859) |
| A* | sim | 197 | 12 | 4807 | - | 19187 | 6305 | 13.134 (11.995-19.006) |
| Bellman-Ford | sim | 197 | 12 | n/a | 11 | 169943 | 16056 | 20.076 (19.524-32.061) |

### Aleatório direcionado, 20000 vértices

Grafo: 20000 vértices, 80000 arestas, direcionado, 5 repetições após 3 de aquecimento.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |
|---|---|---|---|---|---|---|---|---|
| BFS | sim | 371 | 13 | 19572 | - | 78291 | 0 | 34.520 (32.440-68.641) |
| DFS | sim | 235211 | 9222 | 17915 | - | 45733 | 0 | 26.183 (23.679-34.433) |
| Dijkstra | sim | 269 | 18 | 19573 | - | 78295 | 25452 | 57.261 (56.515-72.332) |
| A* | sim | 269 | 18 | 19573 | - | 78295 | 25459 | 95.563 (90.898-122.188) |
| Bellman-Ford | sim | 269 | 18 | n/a | 13 | 829979 | 66263 | 173.896 (154.126-200.777) |

### Grade 100 x 100 com 20% de obstáculos (A* se beneficia da heurística)

Grafo: 7997 vértices, 12652 arestas, não direcionado, 15 repetições após 3 de aquecimento.

| Algoritmo | Achou | Custo | Arestas | Expandidos | Passagens | Examinadas | Relaxamentos | Mediana (mín-máx), ms |
|---|---|---|---|---|---|---|---|---|
| BFS | sim | 1980 | 198 | 7974 | - | 25291 | 0 | 6.584 (4.931-12.783) |
| DFS | sim | 61340 | 6134 | 7288 | - | 16026 | 0 | 4.182 (3.935-23.818) |
| Dijkstra | sim | 1980 | 198 | 7976 | - | 25294 | 7975 | 7.655 (6.703-18.455) |
| A* | sim | 1980 | 198 | 7549 | - | 24019 | 7627 | 12.444 (10.993-43.272) |
| Bellman-Ford | sim | 1980 | 198 | n/a | 15 | 351220 | 7975 | 24.565 (24.037-48.555) |

### Leitura dos números

- Quando o grafo é pequeno, todos terminam em menos de 1 ms. O tempo só separa os algoritmos de milhares de vértices em diante.
- O Bellman-Ford examina de 6 a 11 vezes mais arestas que o Dijkstra e leva de 1 a 3 vezes o tempo dele nos grafos de 100 a 20.000 vértices. O custo mínimo é o mesmo.
- A BFS acha caminhos com número de arestas igual ou menor que o do Dijkstra (11 contra 12 no grafo de 5.000 vértices), mas o custo fica de 12% a 57% acima do mínimo. A DFS devolve caminhos com dezenas a milhares de arestas e custo muito acima do mínimo (por exemplo 235.211 contra 269 no maior grafo).
- O A* não ajudou nos grafos aleatórios. As coordenadas são sorteadas sem relação com os pesos, a escala da heurística fica perto de zero e o A* paga o cálculo da heurística sem podar nada. Na grade 100 x 100, onde peso e geometria coincidem, ele expandiu 7.549 vértices contra 7.976 do Dijkstra, um ganho de 5%, limitado porque o destino fica no canto oposto e os obstáculos forçam desvios. No cenário "Grade com obstáculos" (16 x 10), o ganho foi de 103 contra 127 expansões, 19%.
- Em todos os casos em que há caminho, Dijkstra, A* e Bellman-Ford chegaram ao mesmo custo.

## Limitações observadas

- Os E2E rodam em Chromium, Firefox e WebKit (Playwright). Safari em aparelho físico e telas de toque reais não foram testados; o WebKit do Playwright é o mesmo motor, mas não é o Safari completo.
- A heurística do A* depende da relação entre pesos e desenho. Em grafos arbitrários ela degenera para h = 0, sem perda de correção.
- A medição usa `performance.now()` com aquecimento e repetições, e mostra mediana e intervalo mínimo-máximo. Continua adequada para comparar ordens de grandeza, não para benchmark fino.
- Não há teste de carga nem de rede porque não existe servidor.
- A avaliação de desempenho da página (por exemplo Lighthouse) não foi executada nesta rodada. Os limites de tempo de carga e execução dos E2E são verificações grosseiras.
- A validação "acadêmica" compara com NetworkX e com algoritmos de referência escritos para os testes. Não há prova formal de correção.
