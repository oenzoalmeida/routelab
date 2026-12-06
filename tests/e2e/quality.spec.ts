import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { chooseScenario, open, runAndFinish } from './helpers';

const tabs = ['lab', 'compare', 'docs'] as const;

test.describe('Acessibilidade', () => {
  for (const t of tabs) {
    test(`axe WCAG 2.1 AA sem violações na aba ${t}`, async ({ page }) => {
      await open(page);
      await chooseScenario(page, 'Pesos negativos sem ciclo');
      if (t === 'lab') {
        await page.getByTestId('algo-bellman-ford').check();
        await runAndFinish(page);
      }
      if (t === 'compare') {
        await page.getByTestId('tab-compare').click();
        await page.getByTestId('compare-run').click();
      }
      if (t === 'docs') await page.getByTestId('tab-docs').click();
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    });
  }

  test('todo o fluxo principal funciona só com o teclado', async ({ page }) => {
    await open(page);
    await page.getByTestId('run').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('step-text')).not.toBeEmpty();
    await page.getByTestId('step-last').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('headline')).toBeVisible();
    const tab = page.getByTestId('tab-compare');
    await tab.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('compare-run')).toBeVisible();
  });

  test('os vértices têm nome acessível e papel de botão', async ({ page }) => {
    await open(page);
    const first = page.locator('[data-node]').first();
    await expect(first).toHaveAttribute('role', 'button');
    await expect(first).toHaveAttribute('aria-label', /Vértice/);
  });
});

test.describe('Responsividade', () => {
  for (const [w, h] of [[320, 700], [390, 844], [768, 1024], [1280, 800], [1920, 1080]]) {
    test(`sem rolagem horizontal e com controles visíveis em ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      await page.getByTestId('run').click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await expect(page.getByTestId('canvas')).toBeVisible();
      await expect(page.getByTestId('run')).toBeVisible();
      const canvas = (await page.getByTestId('canvas').boundingBox())!;
      expect(canvas.width).toBeGreaterThan(Math.min(w - 50, 500));
      // alvos de toque mínimos de 44px nos botões principais
      // em telas estreitas o painel de edição abre recolhido; abre antes de medir a ferramenta
      const editPanel = page.getByTestId('panel-edit');
      if (!(await editPanel.evaluate((el) => (el as HTMLDetailsElement).open))) await editPanel.locator('summary').click();
      for (const id of ['run', 'step-next', 'tool-select']) {
        const b = (await page.getByTestId(id).boundingBox())!;
        expect(b.height, `altura do botão ${id}`).toBeGreaterThanOrEqual(43.5);
      }
    });
  }

  test('tabelas largas rolam dentro do próprio contêiner no celular', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page);
    await page.getByTestId('tab-compare').click();
    await page.getByTestId('compare-run').click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('Segurança e desempenho', () => {
  test('a CSP do vercel.json não gera violações e não há recursos externos', async ({ page, baseURL }) => {
    const external: string[] = [];
    // "Local" é a origem servida: 127.0.0.1 no CI, ou a URL pública quando a suíte roda contra um deploy
    // (E2E_BASE_URL). Antes o teste fixava http://127.0.0.1 e marcava os próprios arquivos do app como
    // externos ao rodar contra o pages.dev; a cobertura é a mesma: qualquer origem diferente falha.
    const local = new URL(baseURL ?? 'http://127.0.0.1:4173').origin;
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith('http')) return;
      if (new URL(u).origin !== local) external.push(u);
    });
    const violations = await open(page);
    await runAndFinish(page);
    await page.getByTestId('tab-compare').click();
    await page.getByTestId('compare-run').click();
    await page.getByTestId('tab-docs').click();
    expect(violations).toEqual([]);
    expect(external).toEqual([]);
  });

  test('página não usa armazenamento nem cookies', async ({ page, context }) => {
    await open(page);
    await runAndFinish(page);
    const store = await page.evaluate(() => ({ ls: localStorage.length, ss: sessionStorage.length }));
    expect(store).toEqual({ ls: 0, ss: 0 });
    expect(await context.cookies()).toEqual([]);
  });

  test('carga inicial e execução em grafo de 500 vértices são rápidas', async ({ page }) => {
    const t0 = Date.now();
    await open(page);
    const load = Date.now() - t0;
    expect(load).toBeLessThan(4000);
    await page.getByTestId('tool-select').click();
    await page.locator('input[type="number"]').first().fill('500');
    await page.getByTestId('random').click();
    await expect(page.locator('[data-node]')).toHaveCount(500);
    const t1 = Date.now();
    await page.getByTestId('run').click();
    await expect(page.getByTestId('headline')).toBeVisible();
    expect(Date.now() - t1).toBeLessThan(3000);
    await expect(page.getByTestId('notice')).toContainText('sem animação');
  });
});
