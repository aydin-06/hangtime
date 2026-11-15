# Hangtime

A private, invite-only web app for one friend group of about 10 people. It answers one question: **who is free, when, and where should we go.**

- **Availability:** a recurring weekly busy grid, one-off conflicts, optional labels, and a group heatmap.
- **Map:** meetup places and a home pin for each member (Leaflet + OpenStreetMap).
- **Plans:** proposed hangouts with In / Maybe / Out RSVPs. A plan confirms itself when enough people are in.
- **Ask:** a chatbot that checks the group's real data and drafts a plan you post with one tap.
- **WhatsApp share:** every plan has a button that opens WhatsApp with the message ready to send.

Stack: Next.js 16 (App Router, TypeScript strict) on Vercel, Supabase (Postgres, Auth, RLS), Tailwind + shadcn/ui, Vercel AI SDK pointed at Hopscotch.

The app name is read from `NEXT_PUBLIC_APP_NAME`, so you can rename it without touching code.

## Setup, in order

### 1. Create the Supabase project

Create a project at [supabase.com](https://supabase.com). From **Project Settings → API**, copy the **Project URL** and the **anon (publishable) key**.

### 2. Run the migration

Open **SQL Editor**, paste the whole of [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) and run it once. It creates every table, function, view, trigger and row-level-security policy.

### 3. Set the Auth URLs

In **Authentication → URL Configuration**:

- **Site URL:** your `NEXT_PUBLIC_SITE_URL` (for example `https://hangtime.vercel.app`)
- **Redirect URLs:** add `NEXT_PUBLIC_SITE_URL/auth/callback`. For local development also add `http://localhost:3000/auth/callback`.

### 4. Set environment variables in Vercel

In your Vercel project, **Settings → Environment Variables** (see [`.env.example`](.env.example)):

| Variable | Scope | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | public | `Hangtime` |
| `NEXT_PUBLIC_SITE_URL` | public | The deployed origin, no trailing slash. `http://localhost:3000` locally |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key |
| `HOPSCOTCH_API_KEY` | server only | Your Hopscotch key |
| `HOPSCOTCH_BASE_URL` | server only | Copied from the Hopscotch dashboard or docs, **including the `/v1` suffix** |
| `HOPSCOTCH_MODEL` | server only | A model ID from the Hopscotch catalog that supports tool calling |

If a required public variable is missing, the app shows a **Setup needed** page that names it. If the Hopscotch variables are missing, only the Ask tab is affected: it shows "The assistant is unavailable right now" and everything else keeps working. The server also logs the missing names at startup.

> **Hopscotch base URL.** Third-party listings disagree on it (`https://api.hopscotchlabs.ai/v1` and `https://hopscotchlabs.ai/v1` both appear), so it is never hard-coded. Copy it from the Hopscotch dashboard.

### 5. Deploy

Push to GitHub and import the repo in Vercel (or run `vercel --prod`). Set `NEXT_PUBLIC_SITE_URL` to the production URL, then redeploy so the value is baked into the build.

### 6. Sign in, then become the first member and admin

1. Open the site and sign in with your email. You'll get a magic link.
2. In Supabase, open **Table Editor → `group_settings`** and copy the `invite_code`.
3. You land on `/join`. Enter the code and your name. **The first member becomes the admin.**
4. From **Settings**, admins can copy or rotate the invite code and remove members. Share the code with each friend.

> **Email deliverability.** Supabase's built-in email sender is for testing only. It is rate-limited, and **it only delivers to the email addresses of your Supabase organization's team members** (other addresses fail with `email_address_not_authorized`). So before friends can sign in you must configure your own provider under **Authentication → SMTP Settings** (custom SMTP, for example Resend or Postmark), and then raise the email rate limit under **Authentication → Rate Limits**.

#### Magic links on phones

By default Supabase magic links use PKCE, so the link must be opened in the **same browser** that requested it. Opening it from an email app's built-in browser can fail with "link expired". To make links work in any browser, edit **Authentication → Email Templates → Magic Link** and use:

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email">Sign in</a>
```

`/auth/callback` accepts both forms.

## Local development

```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests for `lib/availability.ts` and `lib/geo.ts` |
| `npm run build` | Production build |

## How it works

- **Membership** is a row in `profiles`, keyed on `auth.users.id`. Email addresses are never stored in app tables or policies, so adding Google sign-in later is three steps: enable the provider in Supabase, add a "Continue with Google" button that calls `signInWithOAuth` (there's an empty provider area on `/login`), and confirm an email-first member keeps the same account.
- **Privacy:** members never read each other's `busy_blocks` or `conflicts` directly. Group reads go through the `group_busy_blocks` and `group_conflicts` views, which blank the label unless the row is yours or its owner turned on "Show what I'm busy with". No chatbot tool returns busy labels or home locations.
- **Access:** all reads and writes use the signed-in user's Supabase session. The service-role key is never used.
- **Times** are always displayed and interpreted in `America/Los_Angeles`.
- **Walk times** are straight-line estimates (distance x 1.3 at 80 m/min). They are labelled "about N min walk" everywhere.
- **Chat limit:** 40 messages per member per day (Pacific time), enforced by `bump_chat_usage()`.

Next.js 16 renamed `middleware` to `proxy`, so route gating lives in [`proxy.ts`](proxy.ts).
