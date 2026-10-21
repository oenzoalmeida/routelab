import { useEffect } from 'react';

const BASE_TITLE = 'Passaporte Área 51';

/** Define um título único por página (acessibilidade, histórico e abas do navegador). */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE_TITLE}` : BASE_TITLE;
    return () => { document.title = BASE_TITLE; };
  }, [title]);
}
