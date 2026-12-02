# Homologação #242: carimbos automáticos, "Meus eventos" e nome exibido

Branch `fix/242-manutencao-corretiva`, PR #14 (rascunho, sem merge, sem produção). Custo zero.

## Ordem obrigatória de execução
1. Implementação. 2. Testes automatizados. 3. Aprovação do CI. 4. Aplicação da migração. 5. Homologação funcional. 6. Registro das evidências.

## Registro de incidente: migração 0005 aplicada antes do CI
- A 0005 foi aplicada ao Supabase de homologação (02/12, ~07:30) antes do CI terminar. Foi uma falha de ordem (passo 4 antes do 3).
- Nenhuma reversão ou reaplicação foi feita. Verificação de integridade: settings `auto_stamp_inscrito` e `auto_stamp_ideador` = true, trigger `trg_ideador_primeira_ideia` e índice `stamps_ideador_unico` presentes.
- Depois: CI run #70 no último commit do PR #14 passou (4 verificações), incluindo a suíte `carimbos_0005.sql` (C0-C12) no Postgres descartável. Estado final consistente.
- Regra daqui em diante: migração só é aplicada depois do CI verde; correção, se necessária, por migração corretiva validada.

## Regras de carimbo adotadas (confirmadas pelo Enzo em 02/12)
- INSCRITO: concedido pelo banco ao confirmar inscrição (`register_for_event`). Cancelar revoga o INSCRITO daquele evento; reinscrever reativa o mesmo registro, exceto se um admin o revogou.
- IDEADOR: um por usuário, na primeira ideia com título não vazio (trigger `grant_ideador_on_first_idea`, índice único parcial).
- PRESENÇA: só por `confirm_attendance`, organizador do evento ou admin.
- COLABORADOR e EXECUTOR: comportamento existente preservado.

## Evidências (preview head 986d91a contra Supabase de homologação)
- 8 inscrições paralelas no mesmo evento: 1 sucesso, 7 "Inscrição duplicada"; 1 registro confirmado, 1 INSCRITO ativo.
- Cancelar: registro cancelado, INSCRITO revogado. Reinscrever: confirmada, INSCRITO ativo, sem duplicar.
- 6 ideias paralelas: 6 criadas, exatamente 1 IDEADOR.
- Participante: INSERT direto em `stamps` = 403; `confirm_attendance` em si mesmo negado; sem carimbo PRESENÇA.
- Organizador: `/organizacao` lista só o evento próprio; `promote_initial_admin` não exposta (404).
- Nome exibido: usuário de prova criado com `display_name` "Nome Prova 242" no metadata; o perfil criado por `handle_new_user` ficou com esse nome (não o prefixo do e-mail). Usuários criados direto no dashboard, sem metadata, usam o prefixo do e-mail como fallback.

## "Meus eventos": o que é backend e o que é interface
- Backend (RLS/RPC, suíte C11): `registrations` SELECT só do evento próprio (organizador) ou global (admin); UPDATE de evento e `confirm_attendance` só no evento próprio ou admin.
- Interface: a lista usa `.eq('organizer_id', profile.id)` para não-admin. O SELECT de `events` abertos/encerrados/cancelados é público por desenho, pois o participante precisa listar eventos para se inscrever.

## Revisão de segurança 0004 e 0005
- Todas as funções: SECURITY DEFINER com `search_path = public`; sem EXECUTE para `anon`.
- `event_confirmed_count` (0004): devolve só um número.
- `grant_ideador_on_first_idea` (0005): sem EXECUTE para `authenticated` nem `anon` (só dispara via trigger).
- `register_for_event`, `cancel_registration`, `confirm_attendance`: EXECUTE só para `authenticated`.
- Carimbos não têm INSERT para usuários (403 comprovado).

## Limpeza
- Removido o registro residual de `audit_log` (ação `promote_initial_admin`, ator nulo) da homologação anterior.
- Usuários, evento, inscrições, ideias, carimbos e logs de teste removidos. Contagem final: 0 usuários, 0 perfis, 0 eventos, 0 inscrições, 0 ideias, 0 carimbos, 0 logs, 0 admins.
- Para os testes, o e-mail de 2 usuários fictícios foi confirmado por SQL; a confirmação de e-mail do projeto segue ligada.

## Pendências separadas
- E-mail do administrador definitivo (nenhuma promoção feita).
- SMTP (remetente dedicado ainda não decidido).
