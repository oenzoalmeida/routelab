import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { chooseScenario, open } from './helpers';

test.describe('Importação, exportação e comparação', () => {
  test('exporta e reimporta o grafo sem perda', async ({ page }) => {
    await open(page);
    await chooseScenario(page, 'Pesos negativos sem ciclo');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
    const path = join(tmpdir(), 'routelab-grafo.json');
    await download.saveAs(path);
    const data = JSON.parse(readFileSync(path, 'utf8'));
    expect(data.format).toBe('routelab-graph');
    expect(data.nodes).toHaveLength(5);
    expect(data.directed).toBe(true);
    await chooseScenario(page, 'Mapa de uma cidade');
    await page.getByTestId('import-file').setInputFiles(path);
    await expect(page.getByTestId('notice')).toContainText('Grafo importado: 5 vértices e 6 arestas');
    await expect(page.locator('[data-node]')).toHaveCount(5);
  });

  test('recusa arquivos inválidos com mensagem clara e não altera o grafo', async ({ page }) => {
    await open(page);
    const before = await page.locator('[data-node]').count();
    const bad = join(tmpdir(), 'routelab-ruim.json');
    for (const [content, expected] of [
      ['isto não é json', 'JSON válido'],
      [JSON.stringify({ format: 'routelab-graph', version: 1, directed: true, metric: 'cost', nodes: [{ id: 'a', x: 0, y: 0 }], edges: [{ id: 'e', from: 'a', to: 'zz', weight: 1 }] }), 'vértice inexistente'],
      [JSON.stringify({ format: 'outro' }), 'Formato não reconhecido'],
    ]) {
      writeFileSync(bad, content);
      await page.getByTestId('import-file').setInputFiles(bad);
      await expect(page.getByTestId('notice')).toContainText(expected);
    }
    expect(await page.locator('[data-node]').count()).toBe(before);
  });

  test('rótulo com HTML é exibido como texto e não executa', async ({ page }) => {
    await open(page);
    let dialog = false;
    page.on('dialog', async (d) => { dialog = true; await d.dismiss(); });
    const file = join(tmpdir(), 'routelab-xss.json');
    writeFileSync(file, JSON.stringify({
      format: 'routelab-graph', version: 1, directed: false, metric: 'distance',
      nodes: [{ id: 'a', label: '<img src=x onerror=alert(1)>', x: 100, y: 100 }, { id: 'b', label: 'B', x: 300, y: 200 }],
      edges: [{ id: 'e', from: 'a', to: 'b', weight: 3 }], source: 'a', target: 'b',
    }));
    await page.getByTestId('import-file').setInputFiles(file);
    await expect(page.locator('[data-node]')).toHaveCount(2);
    await page.waitForTimeout(300);
    expect(dialog).toBe(false);
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  });

  test('comparação: cinco algoritmos, valores coerentes e aviso de peso negativo', async ({ page }) => {
    await open(page);
    await page.getByTestId('tab-compare').click();
    await page.getByTestId('compare-run').click();
    const rows = page.locator('table.compare tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(page.locator('tr[data-algo="dijkstra"]')).toContainText('Custo mínimo');
    await expect(page.locator('tr[data-algo="bfs"]')).toContainText('Nenhuma sobre o custo');
    await page.getByTestId('tab-lab').click();
    await chooseScenario(page, 'Pesos negativos sem ciclo');
    await page.getByTestId('tab-compare').click();
    await page.getByTestId('compare-run').click();
    await expect(page.locator('tr[data-algo="dijkstra"]')).toContainText('Recusado: peso negativo');
    await expect(page.locator('tr[data-algo="bellman-ford"]')).toContainText('R$ 7');
  });

  test('medição em grafos aleatórios (até 5.000 vértices) termina e mostra quatro tabelas', async ({ page }) => {
    await open(page);
    await page.getByTestId('tab-compare').click();
    await page.getByTestId('bench-run').click();
    await expect(page.getByRole('heading', { name: /5\.000 vértices/ })).toBeVisible({ timeout: 25000 });
    await expect(page.locator('table.compare')).toHaveCount(4);
  });

  test('aba de teoria apresenta complexidade e limites', async ({ page }) => {
    await open(page);
    await page.getByTestId('tab-docs').click();
    await expect(page.getByText('O(V · E)')).toBeVisible();
    await expect(page.getByText('NP-difíceis')).toBeVisible();
  });
});
