-- Senha redefinida pelo organizador.
--
-- A Edge Function `redefinir-senha` recebe o id do jogador (`players.id`) e
-- precisa saber de qual conta ele é e se essa conta é de organizador (contas de
-- organizador não são redefinidas por ali). A função chama esta consulta com o
-- token de quem pediu: só organizadores recebem a resposta. A troca da senha
-- em si é feita pela função, com a chave service_role, na API de contas.

create function public.account_for_password_reset(pid uuid)
returns table (user_id uuid, name text, email text, organizer boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_organizer() then
    raise exception 'Só organizadores redefinem senhas.' using errcode = '42501';
  end if;
  return query
    select p.user_id, p.name, u.email::text,
           exists (select 1 from public.organizers o where o.user_id = p.user_id)
    from public.players p
    left join auth.users u on u.id = p.user_id
    where p.id = pid;
end;
$$;

revoke execute on function public.account_for_password_reset(uuid) from public, anon;
grant execute on function public.account_for_password_reset(uuid) to authenticated;
