-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "must_change_password".
-- Users given a temporary password (new user, or an admin reset) must choose their
-- own before using the app. The admin-create-user Edge Function sets the flag; it is
-- cleared by the database only when the user's password actually changes, so the
-- prompt cannot be skipped by calling the API directly.

alter table public.profiles add column must_change_password boolean not null default false;

create function private.clear_must_change_password() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.profiles set must_change_password = false where id = new.id;
  end if;
  return new;
end $$;
revoke all on function private.clear_must_change_password() from public, anon, authenticated;

create trigger on_auth_user_password_changed
  after update of encrypted_password on auth.users
  for each row execute function private.clear_must_change_password();
