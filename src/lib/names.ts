import { supabase } from './supabase';

/**
 * Nomes de exibição de quem organiza eventos ou autora ideias, via a view
 * public.public_names (só id e display_name, só desses perfis). Não lê a
 * tabela profiles, então não amplia o acesso aos perfis. Falha => sem nomes.
 */
export async function fetchNames(ids: Array<string | null | undefined>): Promise<Record<string, string>> {
  const uniq = [...new Set(ids.filter((i): i is string => !!i))];
  if (uniq.length === 0) return {};
  try {
    const { data, error } = await supabase.from('public_names').select('id, display_name').in('id', uniq);
    if (error || !data) return {};
    return Object.fromEntries((data as Array<{ id: string; display_name: string }>).map((r) => [r.id, r.display_name]));
  } catch {
    return {};
  }
}

/** Mantém o nome que já veio do embed; completa com o da view quando faltar. */
export function pickName<T extends { display_name?: string } | null | undefined>(
  embedded: T, id: string | null | undefined, names: Record<string, string>,
): { display_name: string } | undefined {
  if (embedded && embedded.display_name) return { display_name: embedded.display_name };
  const n = id ? names[id] : undefined;
  return n ? { display_name: n } : undefined;
}
