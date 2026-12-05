import { expect, test } from '@playwright/test';
import { chooseScenario, open, runAndFinish } from './helpers';

test.describe('Laboratório', () => {
  test('abre com um cenário, executa o Dijkstra e mostra o caminho e os indicadores', async ({ page }) => {
    const violations = await open(page);
    await runAndFinish(page);
    await expect(page.getByTestId('headline')).toHaveText('Caminho encontrado.');
    await expect(page.getByTestId('cost')).toContainText('km');
    await expect(page.getByTestId('stats')).toContainText('Vértices expandidos');
    await expect(page.locator('.edge.on-path').first()).toBeVisible();
    expect(violations).toEqual([]);
  });

  test('controles de passo: avançar, voltar, deslizar, reiniciar e reproduzir', async ({ page }) => {
    await open(page);
    await page.getByTestId('run').click();
    await page.getByTestId('step-play').click(); // pausa a reprodução automática
    await page.getByTestId('step-first').click();
    await expect(page.getByTestId('step-text')).toContainText('Início em');
    await page.getByTestId('step-next').click();
    await expect(page.getByText(/Passo 2 de/)).toBeVisible();
    await page.getByTestId('step-prev').click();
    await expect(page.getByText(/Passo 1 de/)).toBeVisible();
    await page.getByTestId('step-range').fill('3');
    await expect(page.getByText(/Passo 4 de/)).toBeVisible();
    await page.getByTestId('speed').selectOption({ label: 'Muito rápida' });
    await page.getByTestId('step-first').click();
    await page.getByTestId('step-play').click();
    await expect(page.getByTestId('step-text')).toContainText('Destino', { timeout: 15000 });
  });

  test('o caminho só aparece no último passo', async ({ page }) => {
    await open(page);
    await page.getByTestId('run').click();
    await page.getByTestId('step-play').click();
    await page.getByTestId('step-first').click();
    await expect(page.locator('.edge.on-path')).toHaveCount(0);
    await page.getByTestId('step-last').click();
    expect(await page.locator('.edge.on-path').count()).toBeGreaterThan(0);
  });

  test('BFS no cenário "Atalho caro" avisa que o custo não é mínimo, Dijkstra acha 40', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Atalho caro');
    await page.getByTestId('algo-bfs').check();
    await runAndFinish(page);
    await expect(page.getByTestId('cost')).toContainText('100');
    await expect(page.getByTestId('result')).toContainText('não o custo');
    await page.getByTestId('algo-dijkstra').check();
    await runAndFinish(page);
    await expect(page.getByTestId('cost')).toContainText('40');
    await expect(page.getByTestId('result')).toContainText('Custo mínimo garantido');
  });

  test('pesos negativos: Dijkstra e A* são recusados, Bellman-Ford resolve com custo 7', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Pesos negativos sem ciclo');
    for (const id of ['dijkstra', 'astar']) {
      await page.getByTestId(`algo-${id}`).check();
      await page.getByTestId('run').click();
      await expect(page.getByTestId('headline')).toContainText('exige pesos não negativos');
    }
    await page.getByTestId('algo-bellman-ford').check();
    await runAndFinish(page);
    await expect(page.getByTestId('cost')).toContainText('7');
  });

  test('ciclo negativo é identificado e o resultado não inventa custo', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Ciclo negativo');
    await page.getByTestId('algo-bellman-ford').check();
    await runAndFinish(page);
    await expect(page.getByTestId('headline')).toContainText('Ciclo negativo alcançável');
    await expect(page.getByTestId('cost')).toHaveCount(0);
  });

  test('caminho inexistente em grafo desconexo', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Grafo desconexo');
    for (const id of ['bfs', 'dfs', 'dijkstra', 'astar', 'bellman-ford']) {
      await page.getByTestId(`algo-${id}`).check();
      await runAndFinish(page);
      await expect(page.getByTestId('headline')).toContainText('Não existe caminho');
    }
  });

  test('A* na grade expande menos vértices que o Dijkstra, com o mesmo custo', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Grade com obstáculos');
    const read = async (id: string) => {
      await page.getByTestId(`algo-${id}`).check();
      await runAndFinish(page);
      const cost = await page.getByTestId('cost').innerText();
      const exp = Number((await page.getByTestId('stats').innerText()).match(/(?:Vértices expandidos|Passagens de relaxamento)\s*(\d+)/)![1]);
      return { cost, exp };
    };
    const d = await read('dijkstra');
    const a = await read('astar');
    expect(a.cost).toBe(d.cost);
    expect(a.exp).toBeLessThan(d.exp);
  });

  test('edição: criar vértices e arestas no desenho, ajustar peso, excluir e alternar direcionado', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Atalho caro');
    await page.getByTestId('tool-delete').click();
    const count0 = await page.locator('[data-node]').count();
    await page.locator('[data-node]').first().dispatchEvent('pointerdown', { pointerId: 1, bubbles: true });
    expect(await page.locator('[data-node]').count()).toBe(count0 - 1);

    await page.getByTestId('tool-vertex').click();
    const box = (await page.getByTestId('canvas-bg').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.06, box.y + box.height * 0.92);
    await page.mouse.click(box.x + box.width * 0.94, box.y + box.height * 0.92);
    expect(await page.locator('[data-node]').count()).toBe(count0 + 1);

    await page.getByTestId('tool-edge').click();
    const nodes = page.locator('[data-node]');
    const n = await nodes.count();
    await nodes.nth(n - 2).click({ force: true });
    await nodes.nth(n - 1).click({ force: true });
    await expect(page.getByTestId('selected-edge')).toBeVisible();
    await page.getByTestId('selected-weight').fill('-2.5');
    await expect(page.locator('.edge.negative').first()).toBeVisible();
    await page.getByTestId('directed').selectOption('d');
    await expect(page.locator('path.edge-line[marker-end]').first()).toBeAttached();
    await page.getByTestId('selected-edge').getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByTestId('selected-edge')).toHaveCount(0);
  });

  test('criar aresta pelo formulário (alternativa ao desenho) e peso decimal', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Atalho caro');
    const before = await page.locator('.edge').count();
    await page.getByTestId('edge-from').selectOption({ label: 'P' });
    await page.getByTestId('edge-to').selectOption({ label: 'Y' });
    await page.getByTestId('edge-weight').fill('2.5');
    await page.getByTestId('add-edge').click();
    expect(await page.locator('.edge').count()).toBe(before + 1);
    await expect(page.getByTestId('selected-weight')).toHaveValue('2.5');
  });

  test('movimento de vértice pelo teclado', async ({ page }) => {
    await open(page);
    const node = page.locator('[data-node]').first();
    const before = await node.getAttribute('transform');
    await node.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    expect(await node.getAttribute('transform')).not.toBe(before);
  });

  test('arrastar um vértice com o mouse muda sua posição', async ({ page }) => {
    await open(page);
    const node = page.locator('[data-node]').first();
    const before = await node.getAttribute('transform');
    const box = (await node.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 90, { steps: 5 });
    await page.mouse.up();
    // WebKit pode atrasar o flush do React quando o processo veio de uma execução pesada; aguarda a mudança em vez de ler uma vez.
    await expect.poll(async () => node.getAttribute('transform'), { timeout: 3000 }).not.toBe(before);
  });
});
