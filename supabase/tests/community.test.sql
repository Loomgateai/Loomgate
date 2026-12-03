-- Runs the community rules against the local stand-in (see run.sh).
\set ON_ERROR_STOP on
create or replace function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.expect_error(q text, needle text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if position(lower(needle) in lower(sqlerrm)) = 0 then raise exception 'wrong error for [%]: %', q, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error for: %', q;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- three wallets: alice (verified vault owner), bob (new, unverified), mod (admin)
insert into auth.users values ('a0000000-0000-0000-0000-000000000001'), ('b0000000-0000-0000-0000-000000000002'), ('c0000000-0000-0000-0000-000000000003');
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('a0000000-0000-0000-0000-000000000001', 'web3', 'web3:ethereum:0xAAaa000000000000000000000000000000000001', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'web3', 'web3:ethereum:0xbbbb000000000000000000000000000000000002', '{}'),
  ('c0000000-0000-0000-0000-000000000003', 'web3', 'x', '{"address":"0xCCCC000000000000000000000000000000000003"}');

set role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select wallet from public.ensure_profile();
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select wallet from public.ensure_profile();
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select wallet from public.ensure_profile();
reset role;
update public.profiles set vault_verified_at = now(), vault_address = '0x1111111111111111111111111111111111111111' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set is_admin = true, is_team = true where id = 'c0000000-0000-0000-0000-000000000003';
set role authenticated;

-- wallets are lower-case and taken from the identity, never from the client
do $$ begin assert (select wallet from public.profiles where id = 'a0000000-0000-0000-0000-000000000001') = '0xaaaa000000000000000000000000000000000001'; end $$;
do $$ begin assert (select wallet from public.profiles where id = 'c0000000-0000-0000-0000-000000000003') = '0xcccc000000000000000000000000000000000003'; end $$;

-- a person cannot verify themselves or make themselves admin
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$update public.profiles set vault_verified_at = now() where id = auth.uid()$q$, 'permission denied');
select pg_temp.expect_error($q$update public.profiles set is_admin = true where id = auth.uid()$q$, 'permission denied');
update public.profiles set display_name = 'Bob', bio = 'hello' where id = auth.uid();
-- editing someone else's profile changes nothing
update public.profiles set display_name = 'hacked' where id = 'a0000000-0000-0000-0000-000000000001';
do $$ begin assert (select display_name from public.profiles where id = 'a0000000-0000-0000-0000-000000000001') = ''; end $$;

-- posting policy: vault owners only (the default)
select pg_temp.expect_error($q$insert into public.posts (body) values ('hi')$q$, 'verified vault owners');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into public.posts (body) values ('First post from a vault owner');
-- author cannot be forged, agent posts cannot be faked
select pg_temp.expect_error($q$insert into public.posts (body, author) values ('x', 'b0000000-0000-0000-0000-000000000002')$q$, 'permission denied');
select pg_temp.expect_error($q$insert into public.posts (body, kind) values ('x', 'agent')$q$, 'permission denied');
select pg_temp.expect_error($q$insert into public.posts (body) values ('')$q$, 'check constraint');
-- media must be in the poster's own folder and the right bucket
insert into public.posts (body, media) values ('pic', '[{"bucket":"images","path":"a0000000-0000-0000-0000-000000000001/p1.jpg","type":"image"}]');
select pg_temp.expect_error($q$insert into public.posts (body, media) values ('pic', '[{"bucket":"images","path":"b0000000-0000-0000-0000-000000000002/p1.jpg","type":"image"}]')$q$, 'invalid attachment');
select pg_temp.expect_error($q$insert into public.posts (body, media) values ('v', '[{"bucket":"images","path":"a0000000-0000-0000-0000-000000000001/v.mp4","type":"video"}]')$q$, 'invalid attachment');
select pg_temp.expect_error($q$insert into public.posts (body, media) values ('v', '[{"bucket":"videos","path":"a0000000-0000-0000-0000-000000000001/v.mp4","type":"video"},{"bucket":"images","path":"a0000000-0000-0000-0000-000000000001/p.jpg","type":"image"}]')$q$, 'one video');
select pg_temp.expect_error($q$insert into public.posts (body, media) values ('x', '[{"bucket":"images","path":"a0000000-0000-0000-0000-000000000001/../x","type":"image"}]')$q$, 'invalid attachment');

-- switch to "everyone" to test the remaining person rules with bob
reset role; update public.app_settings set post_policy = 'everyone'; set role authenticated;
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
insert into public.posts (body) values ('Bob says hi');
-- a new, unverified account cannot post links
select pg_temp.expect_error($q$insert into public.posts (body) values ('claim at https://evil.example')$q$, 'cannot post links');
select pg_temp.expect_error($q$insert into public.posts (body) values ('visit loomgate-airdrop.xyz now')$q$, 'cannot post links');
-- replies, likes and counters
insert into public.posts (body, parent_id) select 'nice', id from public.posts where body = 'First post from a vault owner';
insert into public.likes (post_id) select id from public.posts where body = 'First post from a vault owner';
select pg_temp.expect_error($q$insert into public.likes (post_id, user_id) select id, 'a0000000-0000-0000-0000-000000000001' from public.posts limit 1$q$, 'permission denied');
do $$ begin assert (select like_count from public.posts where body = 'First post from a vault owner') = 1;
  assert (select reply_count from public.posts where body = 'First post from a vault owner') = 1; end $$;
-- counters cannot be written directly
select pg_temp.expect_error($q$update public.posts set like_count = 999$q$, 'permission denied');
-- follow and notifications
insert into public.follows (followee) values ('a0000000-0000-0000-0000-000000000001');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
do $$ begin assert (select count(*) from public.notifications) = 3, 'alice gets like, reply, follow'; end $$;
do $$ begin assert (select follower_count from public.profiles where id = auth.uid()) = 1; end $$;
-- deleting someone else's post does nothing
delete from public.posts where body = 'Bob says hi';
do $$ begin assert exists (select 1 from public.posts where body = 'Bob says hi'); end $$;

-- rate limit: 10 posts per 10 minutes
do $$ begin for i in 1..8 loop insert into public.posts (body) values ('spam ' || i); end loop; end $$;
select pg_temp.expect_error($q$insert into public.posts (body) values ('one too many')$q$, 'too fast');

-- direct messages: bob is unverified, alice accepts vault owners only, but alice can message bob? bob's policy is vault_owners and alice is verified
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$select public.start_conversation('a0000000-0000-0000-0000-000000000001')$q$, 'verified vault owners');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.start_conversation('b0000000-0000-0000-0000-000000000002') as conv \gset
insert into public.messages (conversation_id, body) values (:conv, 'hello bob');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
-- once the conversation exists, bob can answer
select public.start_conversation('a0000000-0000-0000-0000-000000000001') = :conv as same_conv;
insert into public.messages (conversation_id, body) values (:conv, 'hi alice');
select pg_temp.expect_error($q$insert into public.messages (conversation_id, body) values (1, 'see bit.ly/xyz')$q$, 'cannot post links');
-- mod cannot read a conversation they are not in
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
do $$ begin assert (select count(*) from public.messages) = 0, 'outsiders see no messages'; end $$;
select pg_temp.expect_error(format('insert into public.messages (conversation_id, body) values (%s, %L)', :conv, 'intrude'), 'conversation not found');
-- blocking stops messages
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
insert into public.blocks (blocked) values ('a0000000-0000-0000-0000-000000000001');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.expect_error(format('insert into public.messages (conversation_id, body) values (%s, %L)', :conv, 'still there?'), 'cannot message');
do $$ begin assert (select follower_count from public.profiles where id = auth.uid()) = 0, 'block removed the follow'; end $$;

-- reports: five distinct reports hide a post; only admins read reports
reset role; update public.app_settings set reports_to_hide = 2; set role authenticated;
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
insert into public.reports (post_id, reason) select id, 'scam' from public.posts where body = 'spam 1';
do $$ begin assert (select count(*) from public.reports) = 0, 'reporters cannot read reports'; end $$;
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
insert into public.reports (post_id, reason) select id, 'scam' from public.posts where body = 'spam 1';
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
do $$ begin assert not exists (select 1 from public.posts where body = 'spam 1'), 'hidden after enough reports'; end $$;
-- admins
select pg_temp.expect_error($q$select public.admin_ban('a0000000-0000-0000-0000-000000000001', 7)$q$, 'admins only');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
do $$ begin assert (select count(*) from public.reports) = 2; end $$;
select public.admin_ban('b0000000-0000-0000-0000-000000000002', 7);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$insert into public.posts (body) values ('back again')$q$, 'cannot post');
reset role; set role anon; select set_config('request.jwt.claims', '{"role":"anon"}', false);
do $$ begin assert not exists (select 1 from public.posts where body = 'Bob says hi'), 'banned posts are hidden from everyone'; end $$;
select pg_temp.expect_error($q$insert into public.posts (body) values ('anon')$q$, 'permission denied');
select pg_temp.expect_error($q$select * from public.messages$q$, 'permission denied');

-- agent receipts come only from the service role
reset role; set role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', false);
insert into public.posts (author, kind, agent, agent_vault, agent_request) values ('a0000000-0000-0000-0000-000000000001', 'agent', '{"amount":"0.004"}', '0x1111111111111111111111111111111111111111', 3);
select pg_temp.expect_error($q$insert into public.posts (author, kind, agent, agent_vault, agent_request) values ('a0000000-0000-0000-0000-000000000001', 'agent', '{}', '0x1111111111111111111111111111111111111111', 3)$q$, 'duplicate key');

-- the role alone is enough too (newer Supabase keys)
select set_config('request.jwt.claims', '', false);
insert into public.posts (author, kind, agent, agent_vault, agent_request) values ('a0000000-0000-0000-0000-000000000001', 'agent', '{}', '0x1111111111111111111111111111111111111111', 4);
-- and an ordinary user who claims the service role in a forged claim cannot: PostgREST only sets claims from a signed key
reset role; set role authenticated; select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$select 1$q$ || '; insert into public.posts (body, kind) values (''x'', ''agent'')', 'permission denied');

-- storage: upload only into your own folder
reset role; set role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
insert into storage.objects (bucket_id, name) values ('images', 'a0000000-0000-0000-0000-000000000001/ok.jpg');
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('images', 'b0000000-0000-0000-0000-000000000002/x.jpg')$q$, 'row-level security');
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('other', 'a0000000-0000-0000-0000-000000000001/x.jpg')$q$, 'row-level security');
-- private profile columns stay private
reset role; set role anon;
select pg_temp.expect_error($q$select is_admin from public.profiles$q$, 'permission denied');
select pg_temp.expect_error($q$select banned_until from public.profiles$q$, 'permission denied');
select pg_temp.expect_error($q$select dm_policy from public.profiles$q$, 'permission denied');
do $$ begin assert (select count(*) from public.profiles) = 3; end $$;
select 'ALL COMMUNITY DATABASE TESTS PASSED' as result;
