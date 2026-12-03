-- =====================================================================
-- Loomgate Community: posts, images, videos, replies, likes, follows,
-- direct messages, notifications, reports and moderation.
--
-- Run this whole file once in the Supabase dashboard: SQL Editor → New query
-- → paste → Run. It can be run again safely; it only adds what is missing.
--
-- Sign-in is Supabase's own "Sign in with Web3" (Ethereum). Every rule below
-- is enforced by the database itself, so a visitor who skips the website
-- and calls the API directly meets the same limits.
-- =====================================================================

-- ---------------------------------------------------------------- settings
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  -- 'vault_owners': only wallets with a verified Loomgate vault (and the team) may post
  -- 'everyone'    : any signed-in wallet may post
  post_policy text not null default 'vault_owners' check (post_policy in ('vault_owners', 'everyone')),
  -- accounts younger than this cannot post links unless they own a verified vault
  link_min_age_hours int not null default 24 check (link_min_age_hours >= 0),
  posts_per_10_minutes int not null default 10 check (posts_per_10_minutes > 0),
  messages_per_minute int not null default 20 check (messages_per_minute > 0),
  -- a post with this many reports from different people is hidden until an admin looks at it
  reports_to_hide int not null default 5 check (reports_to_hide > 0)
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  wallet text not null unique check (wallet ~ '^0x[0-9a-f]{40}$'),
  display_name text not null default '' check (char_length(display_name) <= 40),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 200),
  dm_policy text not null default 'vault_owners' check (dm_policy in ('everyone', 'vault_owners', 'nobody')),
  agent_feed boolean not null default false,
  -- set only by the verify-vault function, after it reads the chain
  vault_address text check (vault_address is null or vault_address ~ '^0x[0-9a-f]{40}$'),
  vault_kind text,
  vault_verified_at timestamptz,
  agent_synced_upto bigint not null default 0,
  agent_synced_at timestamptz,
  -- set by you in the SQL editor (see supabase/README.md)
  is_team boolean not null default false,
  is_admin boolean not null default false,
  banned_until timestamptz,
  follower_count int not null default 0,
  following_count int not null default 0,
  created_at timestamptz not null default now()
);

-- the wallet behind the signed-in user, read from Supabase's own Web3 identity
create or replace function public.wallet_of(uid uuid)
returns text language sql stable security definer set search_path = public, auth as $$
  select lower(coalesce(
    substring(i.provider_id from '0x[0-9a-fA-F]{40}'),
    i.identity_data ->> 'address',
    substring(i.identity_data::text from '0x[0-9a-fA-F]{40}')))
  from auth.identities i
  where i.user_id = uid and i.provider = 'web3'
  order by i.created_at
  limit 1
$$;

create or replace function public.is_admin(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = uid), false)
$$;
create or replace function public.is_banned(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select banned_until is not null and banned_until > now() from public.profiles where id = uid), true)
$$;
-- true only for an existing profile that is suspended right now (is_banned is also true for a missing profile)
create or replace function public.is_suspended(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and banned_until > now())
$$;
create or replace function public.is_verified(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select vault_verified_at is not null or is_team from public.profiles where id = uid), false)
$$;

-- called by the website right after sign-in; creates the profile on first visit
create or replace function public.ensure_profile()
returns public.profiles language plpgsql security definer set search_path = public as $$
declare w text; p public.profiles;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into p from public.profiles where id = auth.uid();
  if found then return p; end if;
  w := public.wallet_of(auth.uid());
  if w is null or w !~ '^0x[0-9a-f]{40}$' then raise exception 'Sign in with an Ethereum wallet.'; end if;
  insert into public.profiles (id, wallet) values (auth.uid(), w) returning * into p;
  return p;
end $$;

-- ---------------------------------------------------------------- posts
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null default 'user' check (kind in ('user', 'agent')),
  body text not null default '' check (char_length(body) <= 500),
  -- up to four files: [{"bucket":"images","path":"<uid>/<name>","type":"image"}]
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 4),
  parent_id bigint references public.posts (id) on delete cascade,
  -- agent receipts only, written by the sync-agent-status function
  agent jsonb,
  agent_vault text,
  agent_request bigint,
  hidden boolean not null default false,
  like_count int not null default 0,
  reply_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (agent_vault, agent_request),
  check (kind = 'agent' or char_length(btrim(body)) > 0 or jsonb_array_length(media) > 0)
);
create index if not exists posts_feed on public.posts (id desc) where parent_id is null and not hidden;
create index if not exists posts_author on public.posts (author, id desc);
create index if not exists posts_parent on public.posts (parent_id, id);

create table if not exists public.likes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists likes_user on public.likes (user_id);

create table if not exists public.follows (
  follower uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index if not exists follows_followee on public.follows (followee);

create table if not exists public.blocks (
  blocker uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

-- ---------------------------------------------------------------- messages
create table if not exists public.conversations (
  id bigint generated always as identity primary key,
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  a_read_at timestamptz not null default now(),
  b_read_at timestamptz not null default 'epoch',
  unique (a, b),
  check (a < b)
);
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conversation_id bigint not null references public.conversations (id) on delete cascade,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 4),
  created_at timestamptz not null default now(),
  check (char_length(btrim(body)) > 0 or jsonb_array_length(media) > 0)
);
create index if not exists messages_conv on public.messages (conversation_id, id desc);

-- ---------------------------------------------------------------- notifications & reports
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('like', 'reply', 'follow', 'message')),
  post_id bigint references public.posts (id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, id desc);

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  post_id bigint references public.posts (id) on delete cascade,
  message_id bigint references public.messages (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, message_id, profile_id) = 1)
);
create unique index if not exists reports_once_post on public.reports (reporter, post_id) where post_id is not null;
create unique index if not exists reports_once_message on public.reports (reporter, message_id) where message_id is not null;
create unique index if not exists reports_once_profile on public.reports (reporter, profile_id) where profile_id is not null;

-- ---------------------------------------------------------------- shared checks
-- text that looks like a link or a contact handle
create or replace function public.has_link(t text)
returns boolean language sql immutable as $$
  select t ~* '(https?://|www\.|t\.me/|discord\.gg|bit\.ly|[a-z0-9-]+\.(com|io|xyz|run|app|net|org|me|co|gg|link|site|online|finance|dev|ai)\y)'
$$;

-- media items must be files this user uploaded, in the right bucket for their type
create or replace function public.check_media(items jsonb, uid uuid)
returns void language plpgsql stable as $$
declare item jsonb; videos int := 0;
begin
  for item in select * from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object'
       or not (item ->> 'type' in ('image', 'video'))
       or not ((item ->> 'type' = 'image' and item ->> 'bucket' = 'images') or (item ->> 'type' = 'video' and item ->> 'bucket' = 'videos'))
       or (item ->> 'path') is null
       or (item ->> 'path') !~ ('^' || uid::text || '/[A-Za-z0-9._-]{1,80}$') then
      raise exception 'Invalid attachment.';
    end if;
    if item ->> 'type' = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 1 or (videos = 1 and jsonb_array_length(items) > 1) then
    raise exception 'Attach one video, or up to four images.';
  end if;
end $$;

create or replace function public.check_links(t text, uid uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare s public.app_settings; p public.profiles;
begin
  if not public.has_link(t) then return; end if;
  select * into s from public.app_settings where id = 1;
  select * into p from public.profiles where id = uid;
  if p.vault_verified_at is null and not p.is_team and p.created_at > now() - make_interval(hours => s.link_min_age_hours) then
    raise exception 'New accounts cannot post links yet. Verify your vault, or try again in % hours.', s.link_min_age_hours;
  end if;
end $$;

-- ---------------------------------------------------------------- post rules
create or replace function public.before_post()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.app_settings; p public.profiles; recent int; parent public.posts;
begin
  -- agent receipts come from the service role (the sync function) and skip the person checks
  if new.kind = 'agent' then
    if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and current_setting('role', true) is distinct from 'service_role' then raise exception 'Only the sync function writes agent posts.'; end if;
    return new;
  end if;
  new.author := auth.uid();
  new.hidden := false; new.like_count := 0; new.reply_count := 0; new.agent := null; new.agent_vault := null; new.agent_request := null;
  new.created_at := now();
  select * into s from public.app_settings where id = 1;
  select * into p from public.profiles where id = new.author;
  if not found then raise exception 'Create your profile first.'; end if;
  if p.banned_until is not null and p.banned_until > now() then raise exception 'This account cannot post right now.'; end if;
  if s.post_policy = 'vault_owners' and p.vault_verified_at is null and not p.is_team then
    raise exception 'Only verified vault owners can post. Verify your vault on your profile.';
  end if;
  select count(*) into recent from public.posts where author = new.author and created_at > now() - interval '10 minutes';
  if recent >= s.posts_per_10_minutes then raise exception 'You are posting too fast. Try again in a few minutes.'; end if;
  new.body := btrim(new.body);
  perform public.check_links(new.body, new.author);
  perform public.check_media(new.media, new.author);
  if new.parent_id is not null then
    select * into parent from public.posts where id = new.parent_id;
    if not found or parent.hidden then raise exception 'That post is no longer available.'; end if;
    if exists (select 1 from public.blocks where blocker = parent.author and blocked = new.author) then
      raise exception 'You cannot reply to this account.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists before_post on public.posts;
create trigger before_post before insert on public.posts for each row execute function public.before_post();

create or replace function public.after_post()
returns trigger language plpgsql security definer set search_path = public as $$
declare parent_author uuid;
begin
  if tg_op = 'INSERT' and new.parent_id is not null then
    update public.posts set reply_count = reply_count + 1 where id = new.parent_id returning author into parent_author;
    if parent_author is not null and parent_author <> new.author then
      insert into public.notifications (user_id, actor, kind, post_id) values (parent_author, new.author, 'reply', new.id);
    end if;
  elsif tg_op = 'DELETE' and old.parent_id is not null then
    update public.posts set reply_count = greatest(reply_count - 1, 0) where id = old.parent_id;
  end if;
  return null;
end $$;
drop trigger if exists after_post on public.posts;
create trigger after_post after insert or delete on public.posts for each row execute function public.after_post();

create or replace function public.after_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id returning author into who;
    if who is not null and who <> new.user_id then
      insert into public.notifications (user_id, actor, kind, post_id) values (who, new.user_id, 'like', new.post_id);
    end if;
  else
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists after_like on public.likes;
create trigger after_like after insert or delete on public.likes for each row execute function public.after_like();

create or replace function public.before_like()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  if public.is_banned(new.user_id) then raise exception 'This account cannot do that right now.'; end if;
  if not exists (select 1 from public.posts where id = new.post_id and not hidden) then raise exception 'That post is no longer available.'; end if;
  return new;
end $$;
drop trigger if exists before_like on public.likes;
create trigger before_like before insert on public.likes for each row execute function public.before_like();

create or replace function public.before_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.follower := auth.uid();
  if public.is_banned(new.follower) then raise exception 'This account cannot do that right now.'; end if;
  return new;
end $$;
drop trigger if exists before_follow on public.follows;
create trigger before_follow before insert on public.follows for each row execute function public.before_follow();

create or replace function public.after_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set following_count = following_count + 1 where id = new.follower;
    update public.profiles set follower_count = follower_count + 1 where id = new.followee;
    insert into public.notifications (user_id, actor, kind) values (new.followee, new.follower, 'follow');
  else
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower;
    update public.profiles set follower_count = greatest(follower_count - 1, 0) where id = old.followee;
  end if;
  return null;
end $$;
drop trigger if exists after_follow on public.follows;
create trigger after_follow after insert or delete on public.follows for each row execute function public.after_follow();

create or replace function public.before_block()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.blocker := auth.uid();
  -- blocking also ends any follow in either direction
  delete from public.follows where (follower = new.blocker and followee = new.blocked) or (follower = new.blocked and followee = new.blocker);
  return new;
end $$;
drop trigger if exists before_block on public.blocks;
create trigger before_block before insert on public.blocks for each row execute function public.before_block();

create or replace function public.before_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.reporter := auth.uid(); new.resolved := false; new.created_at := now();
  if public.is_banned(new.reporter) then raise exception 'This account cannot do that right now.'; end if;
  if new.message_id is not null and not exists (
    select 1 from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.id = new.message_id and auth.uid() in (c.a, c.b)) then
    raise exception 'Message not found.';
  end if;
  return new;
end $$;
drop trigger if exists before_report on public.reports;
create trigger before_report before insert on public.reports for each row execute function public.before_report();

create or replace function public.after_report()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int; limit_n int;
begin
  if new.post_id is null then return null; end if;
  select reports_to_hide into limit_n from public.app_settings where id = 1;
  select count(distinct reporter) into n from public.reports where post_id = new.post_id and not resolved;
  if n >= limit_n then update public.posts set hidden = true where id = new.post_id; end if;
  return null;
end $$;
drop trigger if exists after_report on public.reports;
create trigger after_report after insert on public.reports for each row execute function public.after_report();

-- ---------------------------------------------------------------- message rules
create or replace function public.start_conversation(other uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them public.profiles; lo uuid; hi uuid; cid bigint;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if other = me then raise exception 'You cannot message yourself.'; end if;
  if public.is_banned(me) then raise exception 'This account cannot send messages right now.'; end if;
  select * into them from public.profiles where id = other;
  if not found then raise exception 'Account not found.'; end if;
  lo := least(me, other); hi := greatest(me, other);
  select id into cid from public.conversations where a = lo and b = hi;
  if found then return cid; end if;
  if exists (select 1 from public.blocks where (blocker = other and blocked = me) or (blocker = me and blocked = other)) then
    raise exception 'You cannot message this account.';
  end if;
  -- allowed when they follow you, when you are the team, or when their message setting lets you in
  if not (exists (select 1 from public.follows where follower = other and followee = me)
          or coalesce((select is_team from public.profiles where id = me), false)
          or them.dm_policy = 'everyone'
          or (them.dm_policy = 'vault_owners' and public.is_verified(me))) then
    raise exception '%', case them.dm_policy
      when 'nobody' then 'This account does not accept new messages.'
      else 'This account only accepts messages from verified vault owners and people it follows.' end;
  end if;
  insert into public.conversations (a, b, a_read_at, b_read_at)
  values (lo, hi, case when lo = me then now() else 'epoch' end, case when hi = me then now() else 'epoch' end)
  returning id into cid;
  return cid;
end $$;

create or replace function public.mark_read(conv bigint)
returns void language sql security definer set search_path = public as $$
  update public.conversations set
    a_read_at = case when a = auth.uid() then now() else a_read_at end,
    b_read_at = case when b = auth.uid() then now() else b_read_at end
  where id = conv and auth.uid() in (a, b)
$$;

create or replace function public.before_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.conversations; other uuid; recent int; s public.app_settings;
begin
  new.sender := auth.uid(); new.created_at := now(); new.body := btrim(new.body);
  select * into c from public.conversations where id = new.conversation_id;
  if not found or new.sender not in (c.a, c.b) then raise exception 'Conversation not found.'; end if;
  if public.is_banned(new.sender) then raise exception 'This account cannot send messages right now.'; end if;
  other := case when c.a = new.sender then c.b else c.a end;
  if exists (select 1 from public.blocks where (blocker = other and blocked = new.sender) or (blocker = new.sender and blocked = other)) then
    raise exception 'You cannot message this account.';
  end if;
  select * into s from public.app_settings where id = 1;
  select count(*) into recent from public.messages where sender = new.sender and created_at > now() - interval '1 minute';
  if recent >= s.messages_per_minute then raise exception 'You are sending messages too fast.'; end if;
  perform public.check_links(new.body, new.sender);
  perform public.check_media(new.media, new.sender);
  return new;
end $$;
drop trigger if exists before_message on public.messages;
create trigger before_message before insert on public.messages for each row execute function public.before_message();

create or replace function public.after_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.conversations;
begin
  update public.conversations set last_at = new.created_at,
    a_read_at = case when a = new.sender then new.created_at else a_read_at end,
    b_read_at = case when b = new.sender then new.created_at else b_read_at end
  where id = new.conversation_id returning * into c;
  return null;
end $$;
drop trigger if exists after_message on public.messages;
create trigger after_message after insert on public.messages for each row execute function public.after_message();

-- ---------------------------------------------------------------- admin
create or replace function public.admin_hide_post(post bigint, hide boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  update public.posts set hidden = hide where id = post;
  if not hide then update public.reports set resolved = true where post_id = post; end if;
end $$;
create or replace function public.admin_ban(who uuid, days int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  if public.is_admin(who) then raise exception 'Admins cannot be banned here.'; end if;
  update public.profiles set banned_until = case when days <= 0 then null else now() + make_interval(days => days) end where id = who;
  if days > 0 then update public.posts set hidden = true where author = who and kind = 'user'; end if;
end $$;
create or replace function public.admin_resolve_report(report bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  update public.reports set resolved = true where id = report;
end $$;

-- ---------------------------------------------------------------- access
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

revoke all on public.app_settings, public.profiles, public.posts, public.likes, public.follows, public.blocks,
  public.conversations, public.messages, public.notifications, public.reports from anon, authenticated;

grant select on public.app_settings, public.posts, public.likes, public.follows to anon, authenticated;
-- profiles: only the public columns; people read their own full row through ensure_profile()
grant select (id, wallet, display_name, bio, avatar_path, vault_address, vault_verified_at, is_team, follower_count, following_count, created_at)
  on public.profiles to anon, authenticated;
grant update (display_name, bio, avatar_path, dm_policy, agent_feed) on public.profiles to authenticated;
grant insert (body, media, parent_id) on public.posts to authenticated;
grant delete on public.posts to authenticated;
grant insert (post_id), delete on public.likes to authenticated;
grant insert (followee), delete on public.follows to authenticated;
grant select, insert (blocked), delete on public.blocks to authenticated;
grant select on public.conversations to authenticated;
grant select, insert (conversation_id, body, media) on public.messages to authenticated;
grant select, update (read) on public.notifications to authenticated;
grant select, insert (post_id, message_id, profile_id, reason) on public.reports to authenticated;

drop policy if exists "settings are public" on public.app_settings;
create policy "settings are public" on public.app_settings for select using (true);

drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "read visible posts" on public.posts;
create policy "read visible posts" on public.posts for select using (
  (not hidden and not public.is_suspended(author))
  or author = auth.uid() or public.is_admin(auth.uid()));
drop policy if exists "write own posts" on public.posts;
create policy "write own posts" on public.posts for insert to authenticated with check (author = auth.uid());
drop policy if exists "delete own posts" on public.posts;
create policy "delete own posts" on public.posts for delete to authenticated using (author = auth.uid() or public.is_admin(auth.uid()));

drop policy if exists "likes are public" on public.likes;
create policy "likes are public" on public.likes for select using (true);
drop policy if exists "like as yourself" on public.likes;
create policy "like as yourself" on public.likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "unlike your own" on public.likes;
create policy "unlike your own" on public.likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "follows are public" on public.follows;
create policy "follows are public" on public.follows for select using (true);
drop policy if exists "follow as yourself" on public.follows;
create policy "follow as yourself" on public.follows for insert to authenticated with check (follower = auth.uid());
drop policy if exists "unfollow your own" on public.follows;
create policy "unfollow your own" on public.follows for delete to authenticated using (follower = auth.uid());

drop policy if exists "own blocks" on public.blocks;
create policy "own blocks" on public.blocks for all to authenticated using (blocker = auth.uid()) with check (blocker = auth.uid());

drop policy if exists "own conversations" on public.conversations;
create policy "own conversations" on public.conversations for select to authenticated using (auth.uid() in (a, b));
drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages for select to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.a, c.b)));
drop policy if exists "send in own conversations" on public.messages;
create policy "send in own conversations" on public.messages for insert to authenticated with check (
  sender = auth.uid() and exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.a, c.b)));

drop policy if exists "own notifications" on public.notifications;
create policy "own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "mark own notifications" on public.notifications;
create policy "mark own notifications" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "file a report" on public.reports;
create policy "file a report" on public.reports for insert to authenticated with check (reporter = auth.uid());
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated using (public.is_admin(auth.uid()));

revoke execute on function public.wallet_of(uuid), public.check_media(jsonb, uuid), public.check_links(text, uuid) from public, anon, authenticated;
revoke execute on function public.ensure_profile(), public.start_conversation(uuid), public.mark_read(bigint),
  public.admin_hide_post(bigint, boolean), public.admin_ban(uuid, int), public.admin_resolve_report(bigint) from public, anon;
grant execute on function public.ensure_profile(), public.start_conversation(uuid), public.mark_read(bigint),
  public.admin_hide_post(bigint, boolean), public.admin_ban(uuid, int), public.admin_resolve_report(bigint) to authenticated;

-- ---------------------------------------------------------------- files
-- images: 5 MB each; videos: 50 MB each (the most Supabase's free plan accepts per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('images', 'images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('videos', 'videos', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "upload to own folder" on storage.objects;
create policy "upload to own folder" on storage.objects for insert to authenticated with check (
  bucket_id in ('images', 'videos')
  and (storage.foldername(name))[1] = auth.uid()::text
  and not public.is_banned(auth.uid()));
drop policy if exists "delete own files" on storage.objects;
create policy "delete own files" on storage.objects for delete to authenticated using (
  bucket_id in ('images', 'videos') and (storage.foldername(name))[1] = auth.uid()::text);
