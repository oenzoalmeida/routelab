import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
const favicon = hrefs.find((href) => href.startsWith('data:image/svg+xml,'));

describe('favicon encoding', () => {
  it('uses percent-encoded SVG elements', () => {
    expect(favicon).toBeTruthy();
    expect(favicon).toContain('%3Csvg');
    expect(favicon).toContain('%3C/svg%3E');
    expect(decodeURIComponent(favicon!)).toContain('🛸');
  });
  it('does not embed raw SVG markup in attribute values', () => {
    expect(favicon).not.toContain('<svg');
    expect(favicon).not.toContain('</svg>');
  });
});
