import { useEffect } from 'react';

const BASE_TITLE = 'RouteLab: laboratório de grafos e rotas';

/** Define um título por seção (acessibilidade, histórico e abas do navegador). Herdado do Passaporte Área 51. */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · RouteLab` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [title]);
}
