-- Rollback da 0005: volta ao comportamento da 0001 (carimbo Inscrito desligado).
drop trigger if exists trg_ideador_primeira_ideia on public.ideas;
drop function if exists public.grant_ideador_on_first_idea();
drop index if exists public.stamps_ideador_unico;
update public.app_settings set value = 'false'::jsonb where key = 'auto_stamp_inscrito';
delete from public.app_settings where key = 'auto_stamp_ideador';
-- register_for_event / cancel_registration voltam às versões de 0001_init.sql
-- reaplicando os blocos correspondentes daquele arquivo.
