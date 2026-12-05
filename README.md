# RouteLab

Laboratório interativo para montar grafos, calcular rotas e comparar algoritmos. Você desenha vértices e arestas (direcionadas ou não, com peso de distância, tempo ou custo), escolhe origem e destino e vê BFS, DFS, Dijkstra, A* e Bellman-Ford rodando passo a passo, com contadores de trabalho e tempo.

O projeto nasceu da reformulação do Passaporte Área 51. O repositório, a data de criação e todo o histórico Git foram mantidos. A versão anterior continua na branch `preserve/passaporte-area-51-v0.1`.

![Laboratório com o Dijkstra em execução](docs/screenshots/2-01-laboratorio-dijkstra-passo-a-passo.png)

## O que faz

- Editor de grafo no navegador: criar, mover, renomear e excluir vértices e arestas, com mouse, toque ou teclado. Também há formulário para criar arestas sem usar o desenho.
- Grafos direcionados e não direcionados, arestas paralelas e laços, pesos reais (inclusive negativos).
- Cinco algoritmos, separados na interface por tipo: busca (BFS, DFS) e menor caminho (Dijkstra, A*, Bellman-Ford).
- Execução passo a passo: reproduzir, pausar, avançar, voltar, arrastar pela linha do tempo e ajustar a velocidade. Cada passo tem uma frase explicando o que aconteceu.
- Zoom, deslocamento da visão (pan) e reenquadramento do desenho, por botões e arrastando o fundo.
- Casos especiais tratados e explicados: destino inalcançável, peso negativo (Dijkstra e A* recusam a execução), ciclo negativo alcançável (Bellman-Ford informa os vértices do ciclo).
- Comparação dos cinco algoritmos no mesmo grafo: custo, número de arestas, garantia, vértices expandidos, passagens de relaxamento (Bellman-Ford), arestas examinadas, relaxamentos, tamanho máximo da fronteira e tempo mediano.
- Medição em grafos aleatórios de 100 a 5.000 vértices.
- Sete cenários de demonstração, cada um com a observação do que vale notar.
- Importação e exportação em JSON, com validação de formato, tipos, limites e referências.
- Aba de teoria com complexidade, condições de cada algoritmo e limitações.

## Como rodar

Requer Node 22.

```bash
npm ci
npm run dev        # servidor de desenvolvimento
npm test           # testes dos algoritmos e da importação (Vitest)
npm run build      # typecheck e build de produção em dist/
npm run e2e        # testes de interface, acessibilidade e responsividade (Playwright, após o build)
npm run lint
```

Para o `npm run e2e` na primeira vez: `npx playwright install`. A suite roda em Chromium, Firefox e WebKit; use `--project=chromium` para um navegador só. Em telas de até 900 px, algoritmo, grafo, execução e resultado vêm primeiro e os painéis de configuração abrem recolhidos.

## Estrutura

```
src/algorithms/   algoritmos, tipos, importação, cenários e geradores (sem React)
src/components/   editor SVG, comparação e teoria
src/App.tsx       estado da tela e painéis
tests/            testes dos algoritmos, referência independente e E2E (tests/e2e)
scripts/          gerador das referências (NetworkX), benchmark e captura de telas
docs/             arquitetura, algoritmos, metodologia e resultados
```

Não há backend nem banco de dados. Os grafos têm dezenas ou centenas de vértices, cabem na memória da página e saem em JSON. Um servidor ou PostgreSQL só acrescentaria custo e superfície de ataque. O raciocínio completo está em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Capturas de tela

Em `docs/screenshots/`, os arquivos `01` a `09` são as telas de antes do refinamento final. Os arquivos que começam com `1-` a `10-` (por exemplo `9-08-teoria-e-limites.png`) são as telas de depois, incluindo `1-10-zoom-no-mapa.png`. O prefixo numérico extra vem do envio pela interface do GitHub. O `scripts/capture.mjs` regenera o conjunto.

## Documentação

- [Arquitetura e decisões](docs/ARQUITETURA.md)
- [Algoritmos, complexidade e garantias](docs/ALGORITMOS.md)
- [Metodologia e resultados dos testes](docs/METODOLOGIA.md)

## Limites

- O grafo existe só na página. Exporte o JSON para guardar.
- Acima de 60 vértices o desenho fica compacto, sem rótulos e sem pesos nas arestas.
- A animação passo a passo vale para até 150 vértices. Acima disso o resultado é calculado sem animação.
- Distância, tempo e custo são rótulos. O RouteLab não converte uma unidade em outra nem usa dados reais de mapas.
- O RouteLab resolve menor caminho entre dois vértices. Roteamento com várias paradas, caixeiro-viajante e problemas de frota são NP-difíceis e não estão aqui.
- Os tempos dependem do navegador e da máquina. Compare algoritmos entre si na mesma execução.
