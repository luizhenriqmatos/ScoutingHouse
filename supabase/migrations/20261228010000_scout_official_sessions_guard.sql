-- Candidate release hardening. Requires matching client; do not apply to a hosted DB
-- before approval, compatibility review, backup, and draining all observer queues.
begin;
-- SECURITY INVOKER is intentional: an authenticated API session must never write
-- match-linked summaries, while the checked SECURITY DEFINER closure RPC can.
create function private.scout_guard_linked_session() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('anon','authenticated') then
    if (tg_op <> 'INSERT' and (old.match_id is not null or old.id like 'match-%')) or
       (tg_op <> 'DELETE' and (new.match_id is not null or new.id like 'match-%')) then
      raise exception 'Sessão de jogo ao vivo protegida: use a revisão da comissão.' using errcode='P0001';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function private.scout_guard_linked_session() from public,anon,authenticated;
create trigger scout_sessions_linked_guard before insert or update or delete on public.scout_sessions
for each row execute function private.scout_guard_linked_session();

-- Moving an existing event/lineup row between matches bypasses a guard which
-- checks NEW.match_id only. Both are immutable identity fields for API writes.
create function private.scout_guard_match_child_identity() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('anon','authenticated') and
     (new.match_id,new.team_id) is distinct from (old.match_id,old.team_id) then
    raise exception 'Identidade da partida protegida.' using errcode='P0001';
  end if;
  return new;
end $$;
revoke all on function private.scout_guard_match_child_identity() from public,anon,authenticated;
create trigger match_events_identity_guard before update on public.match_events
for each row execute function private.scout_guard_match_child_identity();
create trigger match_players_identity_guard before update on public.match_players
for each row execute function private.scout_guard_match_child_identity();
-- Match ownership and calendar link can't be changed after creation by clients.
-- Ordinary direct deletes of live/atomic matches would bypass event protection.
-- Administrative retention/deletion remains a separate authorized server process.
create function private.scout_guard_match_identity() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_op='INSERT' and (new.atomic_close_version is not null or new.status='finished') then
      raise exception 'Partida encerrada exige fechamento autorizado.' using errcode='P0001';
    elsif tg_op='UPDATE' and
          (new.id,new.team_id,new.category,new.calendar_event_id) is distinct from
          (old.id,old.team_id,old.category,old.calendar_event_id) then
      raise exception 'Identidade da partida protegida.' using errcode='P0001';
    elsif tg_op='DELETE' and (old.status='live' or old.atomic_close_version is not null) then
      raise exception 'Partida protegida: solicite revisão administrativa.' using errcode='P0001';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function private.scout_guard_match_identity() from public,anon,authenticated;
create trigger matches_release_identity_guard before insert or update or delete on public.matches
for each row execute function private.scout_guard_match_identity();
commit;
