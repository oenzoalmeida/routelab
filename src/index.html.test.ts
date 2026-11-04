import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('favicon encoding', () => {
  it('uses encoded SVG elements in the data URI', () => {
    const favicon = html.match(/href="(data:image\\/svg\\+xml,[^"]+)"/)?.[1];
    expect(favicon).toBeTruthy();
    expect(favicon).toContain('%3Csvg');
    expect(favicon).toContain('%3C/svg%3E');
    expect(decodeURIComponent(favicon!)).toContain('🛸');
  });
  it('does not embed raw SVG markup in attribute values', () => {
    expect(html).not.toMatch(/href="data:image\\/svg\\+xml,<svg/);
  });
});
