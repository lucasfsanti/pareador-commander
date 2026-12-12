-- Avisos de novidades lidos por cada organizador.
--
-- O site mostra aos organizadores uma janela com os avisos de novidades
-- (`app/domain/novidades.ts`) até que cada um marque os seus como lidos. O
-- controle é por conta: o que um organizador marca continua aparecendo para os
-- outros, e vale em qualquer computador em que ele entrar.
--
-- Cada linha é um aviso lido por uma conta. O app guarda uma cópia no navegador
-- e sobe o que foi marcado sem internet na próxima vez que o site abrir. Sem
-- esta migração, os lidos ficam só no navegador (o site funciona igual).

create table public.news_reads (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  /** Id do aviso em `NOVIDADES` (`AAAA-MM-DD`, com sufixo para um segundo aviso no mesmo dia). */
  news_id text not null check (char_length(news_id) between 1 and 40),
  read_at timestamptz not null default now(),
  primary key (user_id, news_id)
);

alter table public.news_reads enable row level security;

-- Cada conta vê só os próprios lidos.
create policy "os próprios avisos lidos" on public.news_reads
  for select to authenticated using (user_id = (select auth.uid()));

-- Só organizadores marcam (jogadores não veem a janela), e só para si mesmos.
create policy "organizador marca os próprios avisos" on public.news_reads
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_organizer());

grant select, insert on public.news_reads to authenticated;
