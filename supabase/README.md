# Loomgate Community: setup

Community is the feed at `loomgate.run/#/community`: posts with images or a video, replies, likes,
follows, direct messages, notifications, agent receipts, reports and moderation.

The website itself stays a static site on GitHub Pages. Accounts, posts, files and messages live in a
[Supabase](https://supabase.com) project that you own. Until `docs/config.js` holds that project's URL
and public key, the Community page only shows "Coming soon", so this branch is safe to publish first.

| File | What it is |
| --- | --- |
| `migrations/0001_community.sql` | Tables, access rules, limits and moderation. Run once in the SQL editor. |
| `functions/community/index.ts` | Server function: verifies vault ownership on Robinhood Chain and writes agent receipts. |
| `tests/` | Tests for both, on a local Postgres and a local chain (`npm run test:community`). |

## 1. Create the project

1. Sign up at supabase.com and create a new project. Pick the region closest to most of your users
   (for Indonesia: Southeast Asia, Singapore). Keep the database password somewhere safe; the site never needs it.

## 2. Create the tables

1. In the project, open **SQL Editor → New query**.
2. Paste the whole of `migrations/0001_community.sql` and press **Run**. It ends with "Success. No rows returned".
   Running it again later is safe.

## 3. Turn on wallet sign-in

1. **Authentication → Sign In / Providers → Web3 Wallet**: enable it, with **Ethereum** switched on.
2. **Authentication → URL Configuration**: set **Site URL** to `https://loomgate.run` and add
   `https://loomgate.run/**` to the redirect URLs. The sign-in message names the site, and Supabase checks it.
3. Leave the other providers (email and so on) off unless you want them.

## 4. Deploy the server function

1. **Edge Functions → Deploy a new function → Via editor**.
2. Name it `community`, replace the sample code with the whole of `functions/community/index.ts`, press **Deploy**.
   If it was deployed under another name (the editor suggests one, such as `quick-service`), set
   `supabaseFunction` in `docs/config.js` to that name instead.
3. Under the function's **Settings**, switch **Verify JWT with legacy secret** off and save. The function
   checks the sign-in itself (it asks Supabase who the token belongs to and answers 401 otherwise), and the
   legacy check can refuse the tokens that newer projects issue.
4. Optional, under **Edge Functions → Secrets**:
   - `LOOMGATE_SITE` = `https://loomgate.run` so only your site can call it from a browser
   - `LOOMGATE_RPC` = your own Robinhood Chain endpoint, if you have one

With the CLI instead: `supabase functions deploy community`.

## 5. Connect the website

1. **Project Settings → API** (or **API Keys**): copy the **Project URL** and the **anon public** key
   (or the new **publishable** key).
2. In `docs/config.js` fill in:
   ```js
   supabaseUrl: 'https://YOUR-PROJECT.supabase.co',
   supabaseAnonKey: 'eyJ…',
   ```
3. Commit. GitHub Pages publishes it within a minute or two. No rebuild is needed.

Never put the **service_role** or **secret** key in `config.js` or anywhere in this repository. The server
function gets it from Supabase automatically.

## 6. Make yourself a moderator

1. Open `loomgate.run/#/community` and sign in once with the team wallet.
2. In the SQL editor run, with that wallet in lower case:
   ```sql
   update public.profiles set is_admin = true, is_team = true
   where wallet = '0xyour-team-wallet-in-lower-case';
   ```
   `is_team` shows the black **Team** badge; `is_admin` opens the Moderation page and the Hide / Suspend buttons.
   Give `is_team` only to wallets you really control: users are told to trust that badge.

## Settings you can change later (SQL editor)

```sql
-- who may post: 'vault_owners' (default) or 'everyone'
update public.app_settings set post_policy = 'everyone';
-- new accounts may post links after this many hours (verified vault owners at once)
update public.app_settings set link_min_age_hours = 48;
-- posts per 10 minutes, messages per minute, reports from different people that hide a post
update public.app_settings set posts_per_10_minutes = 10, messages_per_minute = 20, reports_to_hide = 5;
```

## What the rules enforce

All of these are checked by the database or the server function, not only by the page:

- A person's wallet comes from Supabase's own Web3 sign-in. Nobody can claim another wallet, give
  themselves a badge, or post as someone else.
- The Vault owner badge is given only by the server function, after it reads Robinhood Chain: the code at
  the address must be a Loomgate vault contract (v0.4 or v0.5, ETH or token) and its owner must be the
  signed-in wallet.
- Agent receipts are written only by the server function, only for paid requests from the person's own
  verified vault, and only if they switched the option on. The agent's note is never published, because an
  agent can be tricked into writing anything.
- Images up to 5 MB, one video up to 50 MB, each person only in their own folder. Images are redrawn in
  the browser before upload, which drops photo location data. Videos are not changed.
- New accounts cannot post or message links for 24 hours unless they own a verified vault.
- Rate limits on posts and messages. Blocks stop replies and messages both ways.
- Messages are readable only by the two people in the conversation. Moderators see a reported message only
  if they are in it; otherwise the report tells them which conversation to ask about.
- A post reported by five different people is hidden until a moderator looks at it.

## Costs and limits

Check the current limits of your Supabase plan. Videos use storage and bandwidth fastest. If you are on
the free plan, consider keeping `post_policy = 'vault_owners'` at launch.

## Privacy and legal pages

The privacy policy and terms on the site now include Community sections, and the Sub-processors page lists
Supabase automatically once `supabaseUrl` is set. Read them and adjust them to your situation before launch.

## Testing locally

`npm run test:community` needs a local PostgreSQL (`PGHOST`, `PGPORT` pointing at it, user `postgres`) and
[Deno](https://deno.com) (`DENO=/path/to/deno`). The SQL tests use a small stand-in for Supabase's `auth` and
`storage` schemas (`tests/mock_supabase.sql`); never run that file on a real project.
