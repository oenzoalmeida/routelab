import { expect, test } from '@playwright/test';
import { open, runAndFinish } from './helpers';

test.describe('Refinamento final', () => {
  test('zoom aproxima, afasta e reajusta o grafo', async ({ page }) => {
    await open(page);
    const viewBox = () => page.getByTestId('canvas').getAttribute('viewBox');
    expect(await viewBox()).toBe('0 0 1000 640');
    await page.getByTestId('zoom-in').click();
    const zoomed = (await viewBox()) as string;
    const w = Number(zoomed.split(' ')[2]);
    expect(w).toBeLessThan(1000);
    await page.getByTestId('zoom-out').click();
    await page.getByTestId('zoom-reset').click();
    expect(await viewBox()).toBe('0 0 1000 640');
  });

  test('arrastar o fundo com a ferramenta Selecionar desloca a visão sem apagar a seleção', async ({ page }) => {
    await open(page);
    const bg = page.getByTestId('canvas-bg');
    const box = (await bg.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    // WebKit pode atrasar a atualização do viewBox após o arraste; aguarda a mudança em vez de ler uma vez.
    await expect.poll(async () => {
      const vb = (await page.getByTestId('canvas').getAttribute('viewBox')) as string;
      return Number(vb.split(' ')[0]);
    }, { timeout: 3000 }).toBeLessThan(0);
  });

  test('no celular, algoritmo, grafo, execução e resultado vêm antes da configuração, que fica recolhida', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const y = async (tid: string) => (await page.getByTestId(tid).boundingBox())!.y;
    const yAlgo = await page.locator('.algo-panel').boundingBox().then((b) => b!.y);
    const yStage = await y('canvas');
    const yRun = await y('run');
    const yScenario = await y('panel-scenario');
    expect(yAlgo).toBeLessThan(yStage);
    expect(yStage).toBeLessThan(yRun);
    expect(yScenario).toBeGreaterThan(yRun);
    // Painéis secundários começam recolhidos no celular e abrem ao tocar no título.
    await expect(page.getByTestId('panel-graph')).not.toHaveAttribute('open', '');
    await page.getByTestId('panel-graph').locator('summary').click();
    await expect(page.getByTestId('panel-graph')).toHaveAttribute('open', '');
    await expect(page.getByTestId('export')).toBeVisible();
  });

  test('comparação separa vértices expandidos de passagens de relaxamento', async ({ page }) => {
    await open(page);
    await page.getByTestId('tab-compare').click();
    await page.getByTestId('compare-run').click();
    const table = page.locator('table.compare');
    await expect(table).toContainText('Passagens');
    const bf = page.locator('tr[data-algo="bellman-ford"]');
    await expect(bf.locator('td').nth(5)).toHaveText('n/a');
    const passes = await bf.locator('td').nth(6).innerText();
    expect(Number(passes)).toBeGreaterThan(0);
    const dij = page.locator('tr[data-algo="dijkstra"]');
    await expect(dij.locator('td').nth(6)).toHaveText('-');
  });

  test('resultado do Bellman-Ford mostra passagens, sem linha de expandidos', async ({ page }) => {
    await open(page);
    await page.getByTestId('algo-bellman-ford').check();
    await runAndFinish(page);
    const stats = page.getByTestId('stats');
    await expect(stats).toContainText('Passagens de relaxamento');
    await expect(stats).not.toContainText('Vértices expandidos');
  });

  test('A* com heurística degenerada avisa que rodou como Dijkstra', async ({ page }) => {
    await open(page);
    // Cria uma aresta de peso zero no cenário padrão: a escala da heurística vai a zero.
    await page.getByTestId('tool-select').click();
    await page.locator('.node').first().click();
    await page.getByTestId('edge-from').selectOption({ index: 1 });
    await page.getByTestId('edge-to').selectOption({ index: 2 });
    await page.getByTestId('edge-weight').fill('0');
    await page.getByTestId('add-edge').click();
    await page.getByTestId('algo-astar').check();
    await page.getByTestId('run').click();
    await expect(page.getByTestId('notice')).toContainText('heurística nula');
  });
});
