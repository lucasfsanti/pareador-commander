-- Catálogo de tags dos torneios.
--
-- Uma tag, depois de usada num torneio, continua existindo mesmo que todos os
-- torneios dela sejam excluídos: segue como sugestão na criação de torneios e
-- como opção nos filtros. Por isso o catálogo é uma tabela própria, que só
-- cresce: cada vez que um torneio é gravado (`save_tournament`), as tags de
-- `data.settings.tags` entram nela; excluir o torneio não mexe no catálogo.
--
-- A chave é `tag_key` (migração `tipos_de_torneio`): "cedh" e "cEDH" são a
-- mesma tag, e vale a grafia da primeira vez. A ordem da chave é a binária
-- (collation "C"), a mesma do app, que pede o catálogo em páginas de 25 em
-- ordem de chave (`key > última da página anterior`).

create table public.tournament_tags (
  key text collate "C" primary key,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);

alter table public.tournament_tags enable row level security;

create policy "leitura" on public.tournament_tags for select using (true);

grant select on public.tournament_tags to anon, authenticated;

/** Guarda no catálogo as tags do torneio gravado (as que já existem ficam como estão). */
create function public.remember_tournament_tags()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tournament_tags (key, name)
  select public.tag_key(tag), min(tag)
  from (
    select btrim(regexp_replace(value, '\s+', ' ', 'g')) as tag
    from jsonb_array_elements_text(
      case when jsonb_typeof(new.data -> 'settings' -> 'tags') = 'array' then new.data -> 'settings' -> 'tags' else '[]'::jsonb end
    )
  ) t
  where char_length(tag) between 1 and 30
  group by public.tag_key(tag)
  on conflict (key) do nothing;
  return null;
end
$$;

create trigger remember_tournament_tags
  after insert or update of data on public.tournaments
  for each row execute function public.remember_tournament_tags();

-- Função de trigger: não precisa ser chamável pela API.
revoke execute on function public.remember_tournament_tags() from public, anon, authenticated;

-- As tags dos torneios que já estão no banco.
insert into public.tournament_tags (key, name)
select public.tag_key(tag), min(tag)
from (
  select btrim(regexp_replace(value, '\s+', ' ', 'g')) as tag
  from public.tournaments t,
       jsonb_array_elements_text(
         case when jsonb_typeof(t.data -> 'settings' -> 'tags') = 'array' then t.data -> 'settings' -> 'tags' else '[]'::jsonb end
       )
) t
where char_length(tag) between 1 and 30
group by public.tag_key(tag)
on conflict (key) do nothing;

-- Tags iniciais do catálogo.
insert into public.tournament_tags (key, name)
select public.tag_key(name), name
from unnest(array[
  'Bracket 1', 'Bracket 2', 'Bracket 3', 'Bracket 4', 'Bracket 5',
  'Tribal', '500', 'cEDH', 'Liga Mensal', 'Playoffs'
]) as t(name)
on conflict (key) do nothing;
