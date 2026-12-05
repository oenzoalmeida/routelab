import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] };
export const SECURITY_HEADERS = vercel.headers[0].headers;

/** Serve a build do preview com os mesmos cabeçalhos do vercel.json, para provar que a política CSP não quebra o app. */
export async function withHeaders(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  page.on('pageerror', (e) => violations.push(`pageerror: ${e.message}`));
  await page.route('**/*', async (route) => {
    const res = await route.fetch();
    const headers = { ...res.headers() };
    for (const h of SECURITY_HEADERS) headers[h.key.toLowerCase()] = h.value;
    await route.fulfill({ response: res, headers });
  });
  return violations;
}

export async function open(page: Page): Promise<string[]> {
  const v = await withHeaders(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'RouteLab', level: 1 })).toBeVisible();
  return v;
}

export async function chooseScenario(page: Page, name: string): Promise<void> {
  await page.getByTestId('scenario').selectOption({ label: name });
}

export async function runAndFinish(page: Page): Promise<void> {
  await page.getByTestId('run').click();
  await page.getByTestId('step-last').click();
}
