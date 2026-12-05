# Algoritmos, complexidade e garantias

V é o número de vértices e E o de arestas. Os algoritmos ficam em `src/algorithms/`, sem dependência de React, e todos devolvem o mesmo formato de resultado (`RunResult`): caminho, custo, número de arestas, contadores de trabalho e, se pedido, os passos da execução.

## Três famílias de problema

**Busca.** Responde se o destino é alcançável e devolve um caminho. BFS e DFS pertencem aqui. Nenhuma das duas olha os pesos.

**Menor caminho.** Minimiza a soma dos pesos entre origem e destino. Dijkstra, A* e Bellman-Ford. É um problema de otimização com solução em tempo polinomial, cada algoritmo com a sua condição de validade.

**Otimização combinatória em geral.** Caixeiro-viajante, roteamento de frota, rota com paradas obrigatórias. São NP-difíceis, não têm algoritmo polinomial conhecido e o RouteLab não os resolve. A interface não os oferece e o texto não sugere que ofereça.

## Resumo

| Algoritmo | Tipo | Tempo | Espaço | Garante | Não garante |
|---|---|---|---|---|---|
| BFS | Busca | O(V + E) | O(V) | Menor número de arestas | Menor peso |
| DFS | Busca | O(V + E) | O(V) | Alcançabilidade | Caminho curto ou barato |
| Dijkstra | Menor caminho | O((V + E) log V) | O(V + E) | Menor peso, com pesos >= 0 | Resultado com pesos negativos |
| A* | Menor caminho | Pior caso igual ao Dijkstra | O(V + E) | Menor peso, com heurística admissível e pesos >= 0 | Mesmo custo do Dijkstra; expansões menores só quando a heurística é informativa |
| Bellman-Ford | Menor caminho | O(V · E) | O(V) | Menor peso com pesos negativos e detecção de ciclo negativo | Velocidade |

## Detalhes de cada implementação

**BFS.** Fila por camadas. Para ao descobrir o destino. O custo exibido é a soma dos pesos do caminho achado, que pode ser maior que o mínimo. A interface avisa isso no resultado.

**DFS.** Pilha explícita com índice do próximo vizinho, não recursão, para não estourar a pilha em grafos longos (testado com um caminho de 50.000 vértices). Devolve o primeiro caminho que encontra, na ordem das arestas.

**Dijkstra.** Heap binário de mínimo com remoção preguiçosa (entradas antigas são ignoradas ao sair). Desempate estável pela ordem de inserção, o que torna a execução reproduzível. Para ao fechar o destino. Se há alguma aresta com peso negativo, recusa a execução com erro explícito em vez de devolver um número possivelmente errado.

**A\*.** Mesmo esqueleto do Dijkstra, ordenado por g + h. A heurística é `h(v) = escala × distância euclidiana(v, destino)` no plano do desenho. A escala é o menor valor de `peso / comprimento no desenho` entre as arestas. Com isso, para qualquer caminho de v ao destino, `custo >= escala × soma dos comprimentos >= escala × distância em linha reta`, então h nunca superestima (admissível) e também respeita a desigualdade triangular (consistente). A garantia de custo mínimo vale para qualquer desenho, mas o ganho só aparece quando os pesos acompanham a geometria. Se a escala é zero, h = 0 e o A* se comporta como o Dijkstra. A opção "Nenhuma" força h = 0. O código reabre um vértice fechado se achar custo menor, o que não deve ocorrer com heurística consistente, mas protege contra erro de arredondamento.

**Bellman-Ford.** Até V passagens de relaxamento sobre todas as arestas, com parada antecipada quando uma passagem não muda nada. Se a passagem de número V ainda melhora algum custo, existe ciclo negativo alcançável. O ciclo é recuperado voltando V vezes pelos predecessores e depois percorrendo-os até fechar. Em seguida o código marca como afetados os vértices alcançáveis a partir do ciclo. Se o destino está entre eles, não existe custo mínimo (cada volta no ciclo reduz o custo). Se não está, o custo continua bem definido e é informado junto com o aviso do ciclo. Em grafo não direcionado, cada aresta vira duas direções, então uma única aresta negativa já forma um ciclo negativo.

## Contadores

| Contador | Significado |
|---|---|
| Expandidos | Vértices retirados da fronteira e processados. Não se aplica ao Bellman-Ford, que não trabalha com fronteira |
| Passagens | Só no Bellman-Ford: varreduras completas de relaxamento sobre as arestas |
| Arestas examinadas | Arestas olhadas ao expandir ou relaxar |
| Relaxamentos | Atualizações bem sucedidas de custo (zero na BFS e na DFS) |
| Fronteira máxima | Maior tamanho da fila, pilha ou heap |
| Tempo | Mediana de execuções sem gravação de passos |

## Casos especiais

- Origem igual ao destino: caminho de um vértice e custo 0.
- Arestas paralelas: o algoritmo usa a mais leve. No desenho, o caminho destaca a mais leve entre dois vértices consecutivos, mesmo se a BFS ou a DFS tiver passado por outra.
- Laços e peso zero: aceitos.
- Vértice inexistente: erro `missing-endpoint`, sem exceção.
