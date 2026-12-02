-- Stub mínimo do schema `auth` do Supabase para rodar a migração e a
-- suíte de regras críticas em PostgreSQL padrão (CI local, sem Supabase).
-- NÃO é usado em produção: no Supabase real, o schema auth já existe.
create extension if not exists pgcrypto;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb
);
-- auth.uid() lê o sub do JWT, como no Supabase (request.jwt.claims).
create or replace function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

