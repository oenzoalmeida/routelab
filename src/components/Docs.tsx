export function Docs() {
  return (
    <section className="panel wide docs" aria-labelledby="docs-title">
      <h2 id="docs-title">Teoria, complexidade e limites</h2>

      <h3>Busca, menor caminho e otimização</h3>
      <p>
        Os cinco algoritmos respondem a perguntas diferentes, e o RouteLab os separa na interface por isso.
      </p>
      <ul>
        <li>
          <strong>Busca</strong> (BFS, DFS): respondem se o destino é alcançável e devolvem um caminho. A BFS minimiza o número de arestas. A DFS não minimiza nada. Nenhuma das duas olha os pesos.
        </li>
        <li>
          <strong>Menor caminho</strong> (Dijkstra, A*, Bellman-Ford): minimizam a soma dos pesos. Cada um tem uma condição: Dijkstra e A* pedem pesos não negativos, Bellman-Ford aceita negativos e acusa ciclo negativo.
        </li>
        <li>
          <strong>Otimização</strong>: o menor caminho é um problema de otimização com solução em tempo polinomial. Problemas como o caixeiro-viajante, a rota com várias paradas obrigatórias ou o roteamento de frota são NP-difíceis e <em>não</em> são resolvidos aqui. Quem usar o RouteLab para planejar uma entrega com várias paradas não obtém a melhor ordem de visitas.
        </li>
      </ul>

      <h3>Complexidade</h3>
      <p className="muted">V é o número de vértices e E o de arestas.</p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabela de complexidade">
        <table className="compare">
          <thead>
            <tr>
              <th scope="col">Algoritmo</th>
              <th scope="col">Tempo</th>
              <th scope="col">Espaço</th>
              <th scope="col">Garante</th>
              <th scope="col">Não garante</th>
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">BFS</th><td>O(V + E)</td><td>O(V)</td><td>Menor número de arestas</td><td>Menor peso</td></tr>
            <tr><th scope="row">DFS</th><td>O(V + E)</td><td>O(V)</td><td>Alcançabilidade</td><td>Caminho curto ou barato</td></tr>
            <tr><th scope="row">Dijkstra</th><td>O((V + E) log V) com heap binário</td><td>O(V + E)</td><td>Menor peso, com pesos &gt;= 0</td><td>Resultado correto com pesos negativos</td></tr>
            <tr><th scope="row">A*</th><td>No pior caso igual ao Dijkstra. Na prática depende da heurística</td><td>O(V + E)</td><td>Menor peso, com heurística admissível e pesos &gt;= 0</td><td>Menos expansões em qualquer grafo</td></tr>
            <tr><th scope="row">Bellman-Ford</th><td>O(V · E)</td><td>O(V)</td><td>Menor peso com pesos negativos. Detecta ciclo negativo alcançável</td><td>Velocidade em grafos grandes</td></tr>
          </tbody>
        </table>
      </div>

      <h3>A* e a heurística usada</h3>
      <p>
        A heurística é a distância em linha reta entre o vértice e o destino no plano do desenho, multiplicada por um fator de escala. O fator é o menor valor de peso dividido pelo comprimento no desenho entre todas as arestas. Com esse fator, nenhum caminho real custa menos que a estimativa, então a heurística é admissível e consistente, e o A* continua devolvendo o custo mínimo. Se o desenho não tem relação com os pesos, o fator fica pequeno e o A* passa a se comportar como o Dijkstra. Mover vértices muda a heurística, nunca o custo mínimo.
      </p>

      <h3>Ciclos negativos</h3>
      <p>
        Se um ciclo alcançável soma peso negativo, dar mais uma volta sempre reduz o custo, e o menor custo até qualquer vértice alcançável a partir dele não existe. O Bellman-Ford detecta esse caso quando a passagem de número V ainda melhora algum custo, e mostra os vértices do ciclo. Se o destino não é alcançável a partir do ciclo, o custo continua definido e é informado.
      </p>

      <h3>Limitações</h3>
      <ul>
        <li>O grafo e o progresso ficam só na memória da página. Exporte o JSON para guardar.</li>
        <li>A visualização passo a passo grava um instantâneo por passo e fica limitada a grafos de até 150 vértices. Acima disso o resultado é calculado sem animação.</li>
        <li>Acima de 60 vértices o desenho fica compacto: sem rótulos e sem pesos nas arestas (o peso aparece ao passar o mouse). O resultado e os indicadores continuam completos.</li>
        <li>A importação aceita até 500 vértices, 5.000 arestas e 1 MB. A medição em grafos aleatórios usa grafos gerados na hora, de até 5.000 vértices, sem desenho.</li>
        <li>Os tempos variam com o navegador e a máquina. Compare algoritmos entre si na mesma execução, não valores absolutos entre máquinas.</li>
        <li>Não há dados reais de mapas: os pesos são os que você define. Distância, tempo e custo são rótulos, e o grafo não converte uma unidade em outra.</li>
        <li>Arestas paralelas são aceitas. Para destacar o caminho no desenho, usa-se a mais leve entre dois vértices consecutivos.</li>
      </ul>
    </section>
  );
}
