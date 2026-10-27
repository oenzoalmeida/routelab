import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Regressão: o favicon em data-URI já usou `<`/`>` crus dentro do atributo href
 * do <link rel="icon">. Parsers não estritamente conformes (extratores de texto,
 * snippets de busca, ferramentas de auditoria) interpretavam o `<svg ...>` embutido
 * como tag e exibiam o texto órfão `"/>` ao lado do título "Passaporte Área 51".
 */

const here = fileURLToPath(new URL('.', import.meta.url));
const html = readFileSync(resolve(here, '../index.html'), 'utf8');

/** Extrai todos os valores de atributos entre aspas duplas. */
const attributeValues = [...html.matchAll(/\s[a-zA-Z-]+="([^"]*)"/g)].map((m) => m[1]);

/** Simula um extrator de texto ingênuo: remove tags `<...>` e devolve o texto restante. */
function naiveTextExtraction(source: string): string {
  return source.replace(/<[^>]*>/g, '');
}

describe('index.html — HTML servido', () => {
  it('não contém `"/>` como texto visível em extração ingênua de texto', () => {
    const text = naiveTextExtraction(html);
    expect(text.includes('"/>')).toBe(false);
    expect(text.includes('/>')).toBe(false);
  });

  it('não contém `<` nem `>` crus em valores de atributos (data URIs devem ser percent-encoded)', () => {
    for (const value of attributeValues) {
      expect(value.includes('<'), `atributo com '<' cru: ${value}`).toBe(false);
      expect(value.includes('>'), `atributo com '>' cru: ${value}`).toBe(false);
    }
  });

  it('favicon continua sendo um data-URI SVG válido com o emoji 🛸', () => {
    const icon = html.match(/<link[^>]*rel="icon"[^>]*href="([^"]*)"/)?.[1]
      ?? html.match(/<link[^>]*href="([^"]*)"[^>]*rel="icon"/)?.[1];
    expect(icon).toBeTruthy();
    expect(icon).toMatch(/^data:image\/svg\+xml,/);
    expect(decodeURIComponent(icon!)).toContain('🛸');
    expect(decodeURIComponent(icon!)).toContain('<svg');
  });
});
