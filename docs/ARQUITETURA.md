# Arquitetura e decisões

## Origem

O RouteLab é a reformulação do Passaporte Área 51, um app de eventos e carimbos digitais com React, Vite, TypeScript e Supabase. O produto é outro, então a aplicação anterior não foi adaptada. A branch `preserve/passaporte-area-51-v0.1` guarda a versão anterior inteira, a `main` não foi alterada e o histórico Git é o mesmo.

## O que foi reaproveitado

| Item | Como entrou |
|---|---|
| Toolchain: React 18, Vite, TypeScript estrito, ESLint flat config, Vitest | Mesma base, versões atualizadas |
| Workflow de CI (lint, typecheck, testes, build) | Mantido, com o E2E acrescentado |
| Hook `usePageTitle` | Portado, com o título do RouteLab |
| Convenções de acessibilidade (alvos de 44 px, `prefers-reduced-motion`, borda de controles com contraste) | Mantidas |
| Histórico, data de criação e identidade do repositório | Preservados |

Não foram reaproveitados: Supabase, autenticação, páginas de eventos, carimbos, painel de administração, Tailwind e as migrações SQL. Nenhum deles tem função num laboratório de grafos. Seguem disponíveis na branch de preservação.

## Backend e PostgreSQL: não

A pergunta foi se havia necessidade real. Não há.

- Os grafos têm de dezenas a centenas de vértices. A execução leva milissegundos no navegador.
- Não existe dado compartilhado entre usuários, conta ou histórico que exigisse persistência no servidor.
- Exportar e importar JSON atende ao uso de guardar e compartilhar um grafo.
- Um servidor traria custo, manutenção, autenticação e superfície de ataque, sem benefício para o produto.

Consequência: o RouteLab é um site estático. Não coleta dados, não usa cookies nem armazenamento do navegador e não faz requisições a terceiros. Se um dia houver compartilhamento por link ou grafos salvos por conta, aí sim se avalia um backend.

## Camadas

```
src/algorithms/    puro TypeScript, sem DOM nem React
  types.ts         Graph, Step, RunResult e demais tipos
  core.ts          contexto de execução: contadores, predecessores, gravação de passos
  bfs.ts dfs.ts dijkstra.ts astar.ts bellmanFord.ts
  heap.ts          heap binário com desempate estável
  io.ts            importação e exportação com validação
  scenarios.ts     cenários de demonstração
  generators.ts    grafos aleatórios e grades reproduzíveis
src/components/    GraphCanvas (SVG), Compare, Docs
src/App.tsx        estado e painéis
```

Os algoritmos não conhecem a interface. Os testes importam `src/algorithms` direto, sem navegador. A interface só consome `RunResult` e a lista de passos.

## Visualização

Cada passo é um instantâneo (visitados, fronteira, custos, predecessores), gravado só quando o `trace` está ligado. Isso torna a execução reversível (voltar um passo é trocar o índice) e dispensa gerar o estado de novo. O custo é O(V) por passo, por isso o limite de 150 vértices para animar. A medição de tempo desconta o tempo gasto gravando passos.

O desenho é SVG, com ponteiro para mouse e toque e setas do teclado para mover vértices. A leitura de tela recebe o nome, o papel (origem ou destino) e o custo conhecido de cada vértice. Rótulos auxiliares (custo e papel) ficam numa camada decorativa separada.

## Segurança

- Importação: tamanho, versão, tipos, limites (500 vértices, 5.000 arestas, 1 MB), referências e duplicatas validados. Campos desconhecidos são descartados.
- Rótulos são exibidos como texto pelo React. Há teste E2E com um rótulo de HTML malicioso.
- `vercel.json` define CSP restritiva (`default-src 'self'`, sem script inline), `nosniff`, `Referrer-Policy: no-referrer`, HSTS e `frame-ancestors 'none'`. O E2E serve a build com esses mesmos cabeçalhos e falha se houver violação de CSP.
- Sem dependência de runtime além de React e React DOM. `npm audit`: 0 vulnerabilidades.

## Publicação

Nada foi publicado. Está pronto para a Vercel Hobby (gratuita) como site estático (`npm run build`, saída em `dist`), sem variáveis de ambiente. A publicação aguarda a aprovação final.
