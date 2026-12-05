// Captura as telas reais do RouteLab a partir do build servido em http://127.0.0.1:4173
import { chromium } from '@playwright/test';

const out = 'docs/screenshots';
const browser = await chromium.launch();
const shot = async (page, name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: false });

const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await desktop.goto('http://127.0.0.1:4173/');
await desktop.getByTestId('run').click();
await desktop.getByTestId('step-play').click();
await desktop.getByTestId('step-first').click();
for (let i = 0; i < 9; i++) await desktop.getByTestId('step-next').click();
await shot(desktop, '01-laboratorio-dijkstra-passo-a-passo');
await desktop.getByTestId('step-last').click();
await shot(desktop, '02-laboratorio-caminho-final');

await desktop.getByTestId('scenario').selectOption({ label: 'Pesos negativos sem ciclo' });
await desktop.getByTestId('algo-dijkstra').check();
await desktop.getByTestId('run').click();
await shot(desktop, '03-dijkstra-recusa-peso-negativo');
await desktop.getByTestId('algo-bellman-ford').check();
await desktop.getByTestId('run').click();
await desktop.getByTestId('step-last').click();
await shot(desktop, '04-bellman-ford-peso-negativo');

await desktop.getByTestId('scenario').selectOption({ label: 'Ciclo negativo' });
await desktop.getByTestId('run').click();
await desktop.getByTestId('step-last').click();
await shot(desktop, '05-ciclo-negativo');

await desktop.getByTestId('scenario').selectOption({ label: 'Grade com obstáculos' });
await desktop.getByTestId('algo-astar').check();
await desktop.getByTestId('run').click();
await desktop.getByTestId('step-last').click();
await shot(desktop, '06-astar-grade');

await desktop.getByTestId('tab-compare').click();
await desktop.getByTestId('compare-run').click();
await desktop.screenshot({ path: `${out}/07-comparacao.png`, fullPage: true });
await desktop.getByTestId('tab-docs').click();
await desktop.screenshot({ path: `${out}/08-teoria-e-limites.png`, fullPage: true });

await desktop.getByTestId('tab-lab').click();
await desktop.getByTestId('scenario').selectOption({ label: 'Mapa de uma cidade' });
await desktop.getByTestId('zoom-in').click();
await desktop.getByTestId('zoom-in').click();
await shot(desktop, '10-zoom-no-mapa');
await desktop.getByTestId('zoom-reset').click();

const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await phone.goto('http://127.0.0.1:4173/');
await phone.getByTestId('run').click();
await phone.getByTestId('step-play').click();
await phone.getByTestId('step-last').click();
await phone.screenshot({ path: `${out}/09-celular-laboratorio.png`, fullPage: true });
await browser.close();
