> **Provenance:** This repository was copied by Claude (Anthropic's Claude Code) from the private `thornless-web/hangtime` repository on the `thornless-web` GitHub account into this account, at Aydin's request. It was built by Aydin working with Claude Code; most commits are co-authored by Claude.

# Hangtime

A private, invite-only web app for a friend group of about 10 people that answers one question: **who is free, when, and where should we go?**

## Overview

- **Group availability:** each member enters a recurring weekly busy grid, one-off conflicts, or imports a calendar (iCal link, or a screenshot read by a vision model). The app merges everyone's free time into a heatmap and "best times" tiles.
- **Map:** meetup places and a home pin per member (Leaflet + OpenStreetMap), with place search, categories, and walk-time ranking.
- **Plans:** proposed hangouts with In / Maybe / Out RSVPs that confirm themselves when enough people are in, plus a one-tap WhatsApp share.
- **Ask:** a chat assistant with 11 server-side tools that query the group's real data (free windows, places, plans, trips) and drafts a plan the user can post. The tools never return busy labels or home coordinates.
- **Scrapbook and wall:** photo/video posts, an admin-arranged collage wall, and reactions.
- **Trips:** per-trip pages with itinerary, lodging, ideas with votes, planning meetings, an approval flow for edits, and expense splitting with settle-up.

## What I built

- **Next.js 16 (App Router, strict TypeScript) on Vercel** with about 31 pages and server actions, backed by **Supabase** (Postgres, Auth, Storage).
- **Database security:** 12 migrations and 81 row-level-security policies. Members, trip planners and admins get different rights, enforced in the database rather than only in the UI.
- **Passwordless sign-in** with one-time codes (no links to click, so email scanners can't use them up) and an invite-code join flow where the first member becomes admin.
- **AI assistant** built on the Vercel AI SDK with an OpenAI-compatible provider, tool calling, per-user rate limits, and a drafted-plan card the user confirms before anything is posted.
- **Privacy-minded media handling:** private storage bucket, signed URLs that expire after an hour, browser-side image resizing, and upload size/duration limits.
- **Testing:** 42 Vitest test files covering availability merging, scheduling, geocoding, trip costs and settlement, and more.

## Tech stack

Next.js 16 · React · TypeScript · Supabase (Postgres, RLS, Auth, Storage) · Tailwind + shadcn/ui · Vercel AI SDK · Leaflet · Vitest · Vercel

## Status

Built for one friend group; not a public product. Setup instructions follow below.

---

# Hangtime

A private, invite-only web app for one friend group of about 10 people. It answers one question: **who is free, when, and where should we go.**

- **Availability:** a recurring weekly busy grid, one-off conflicts, optional labels, and a group heatmap.
- **Map:** meetup places and a home pin for each member (Leaflet + OpenStreetMap).
- **Plans:** proposed hangouts with In / Maybe / Out RSVPs. A plan confirms itself when enough people are in.
- **Ask:** a chatbot that checks the group's real data and drafts a plan you post with one tap.
- **WhatsApp share:** every plan has a button that opens WhatsApp with the message ready to send.
- **Home and wall (Phase 2):** a coming-up strip, a button into the Scheduler, and a collage wall of past adventures. Members post photos and short video; admins arrange the wall, with help from Claude if they like.
- **Trips (Phase 2):** one page per trip with who is going, where we're staying, a travel table, an itinerary, ideas with votes, and planning meetings. Shared details need a trip planner's approval.

Stack: Next.js 16 (App Router, TypeScript strict) on Vercel, Supabase (Postgres, Auth, RLS), Tailwind + shadcn/ui, Vercel AI SDK pointed at Hopscotch.

The app name is read from `NEXT_PUBLIC_APP_NAME`, so you can rename it without touching code.

## Setup, in order

### 1. Create the Supabase project

Create a project at [supabase.com](https://supabase.com). From **Project Settings → API**, copy the **Project URL** and the **anon (publishable) key**.

### 2. Run the migrations

Open **SQL Editor** and run each file in [`supabase/migrations/`](supabase/migrations/) once, in order: `0001_init.sql` first (every table, function, view, trigger and row-level-security policy), then `0002` through `0011`. Phase 2 is `0005_phase2.sql`: posts, the wall, trips, trip edit approvals, the private `media` storage bucket and its policies. `0006_group_calendar.sql` adds plan colours, home-pin places, profile photos, the `suggestions` table and the seven default map places. `0007_geocode_usage.sql` adds the daily place-search limit. `0008_nav_scrapbook.sql` adds `posts.trip_id`, trip cover photos (`trips.cover_path`, the planner-only `set_trip_cover` function and the `trips/` storage rules) and the `resolved` suggestion status. `0009_place_categories.sql` lets a place have several categories (`places.categories`, main first; `places.category` stays as the main one, and a trigger keeps the two in step whichever one is written, even by older code). `0010_suggestions_seen.sql` adds `suggestions.seen_at`. `0011_onboarding_places.sql` adds `profiles.onboarded_at` (everyone who joined before it counts as onboarded), `plans.place_prompt_done_at`, and the indexes behind the map stars. `0006` through `0011` are safe to run twice. With the Supabase CLI: `supabase link` then `supabase db push`.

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
| `GEOCODER_URL` | server only, optional | The place-search service's address. Defaults to OpenStreetMap's Nominatim (`https://nominatim.openstreetmap.org/search`). Change it to switch providers; no code change needed |
| `GEOCODER_USER_AGENT` | server only, optional | Identifies this app to the search service, as its usage policy requires. Defaults to the app name plus `NEXT_PUBLIC_SITE_URL` |
| `HOPSCOTCH_CURATION_MODEL` | server only, optional | A Claude model ID from the Hopscotch catalog for arranging the wall, suggesting blurbs and shortening descriptions. Falls back to `HOPSCOTCH_MODEL` |
| `HOPSCOTCH_VISION_MODEL` | server only, optional | A Claude model ID from the Hopscotch catalog that **accepts image input**, used to read calendar screenshots (My schedule → Screenshot). Falls back to `HOPSCOTCH_CURATION_MODEL`, then `HOPSCOTCH_MODEL`. Which models accept images is not checked by the app: confirm it in the Hopscotch dashboard. If the model can't take images, the tab says "Screenshot reading isn't set up yet." |
| `CALENDAR_ENCRYPTION_KEY` | server only | 32 random bytes, base64 (`openssl rand -base64 32`). Encrypts stored calendar links. Optional: without it, calendar import shows as switched off |
| `CRON_SECRET` | server only | Random secret (`openssl rand -hex 32`) for background calendar refresh. Optional, see "Calendar import" |

If a required public variable is missing, the app shows a **Setup needed** page that names it. If the Hopscotch variables are missing, only the Ask tab is affected: it shows "The assistant is unavailable right now" and everything else keeps working. The server also logs the missing names at startup.

> **Hopscotch base URL.** Third-party listings disagree on it (`https://api.hopscotchlabs.ai/v1` and `https://hopscotchlabs.ai/v1` both appear), so it is never hard-coded. Copy it from the Hopscotch dashboard.

### 5. Deploy

Push to GitHub and import the repo in Vercel (or run `vercel --prod`). Set `NEXT_PUBLIC_SITE_URL` to the production URL, then redeploy so the value is baked into the build.

### 6. Sign in, then become the first member and admin

1. Open the site and enter your email. Hangtime emails you a **one-time code**; type it into the page to sign in. (There is no link to click, so email scanners and in-app mail browsers can't use it up.)
2. In Supabase, open **Table Editor → `group_settings`** and copy the `invite_code`.
3. You land on `/join`. Enter the code and your name. **The first member becomes the admin.**
4. From **Settings**, admins can copy or rotate the invite code and remove members. Share the code with each friend.

> **Email deliverability.** Supabase's built-in email sender is for testing only. It is rate-limited, and **it only delivers to the email addresses of your Supabase organization's team members** (other addresses fail with `email_address_not_authorized`). So before friends can sign in you must configure your own provider under **Authentication → SMTP Settings** (custom SMTP, for example Resend or Postmark), verify your sending domain with that provider, and then raise the email rate limit under **Authentication → Rate Limits**.

#### The sign-in email

The email's wording lives in [`supabase/templates/`](supabase/templates/) and is declared in [`supabase/config.toml`](supabase/config.toml). **Both** templates matter: `confirmation.html` is sent to first-time sign-ups and `magic_link.html` to returning members. Both show `{{ .Token }}` (the code) and deliberately leave out `{{ .ConfirmationURL }}`, because a link and a code are the same one-time token and a link would bring the scanner problem back. After editing, apply them with `supabase config push`. The code's length follows the project's **Authentication → Providers → Email → OTP length** setting (the sign-in page accepts 6 to 10 digits). `/auth/callback` still accepts the older link form (`token_hash` and `type`) so old emails don't dead-end.

## Phase 2: Home, wall and trips

**Navigation.** Four items: Home (`/`), Scheduler, Trips and Scrapbook, all plain links (on phones, the bottom bar). Scheduler always opens the Overview; on phones its four sections (Overview, Plan, Map, Ask) are a row of tabs under a "Scheduler" title on those four pages, and on desktop they expand under the sidebar's Scheduler item (the chevron toggles them). **Overview** (`/scheduler`) is what is happening: upcoming plans as cards with RSVP, a week calendar of confirmed and proposed plans (two chips, Confirmed and Proposed, not remembered), and past plans. **Plan** (`/schedule`) is finding a time: a New plan button, the best free times this week, and the group calendar. **My schedule** (`/schedule/me`) is a separate page with no tab row and a close X in the header; it is reached from the "Update my schedule" button on Plan and in Settings. The account page is the avatar in the header's top right; on `/settings` and below it becomes a close X that returns to the previous page (or Home). `/plans` now redirects to `/scheduler` (keeping a `week`), and `/schedule?view=mine` redirects to `/schedule/me` with its tab, mode and week; `/plans/new` and `/plans/[id]` are unchanged. The scheduler's display name lives in [`lib/names.ts`](lib/names.ts).

**Roles.** There are three: member, trip planner and admin. Admins turn **Trip planner** on or off per member in **Settings → Admin**; admins are always trip planners. Only admins see **Arrange** (the wall editor) and the trip planner switch.

**Posts and media.**

- A post has a title, date, place, who was there, a story of up to 4,000 characters, and up to 10 photos and videos (at most 2 videos).
- Photos are resized in the browser to 2,000 px on the long edge as JPEG and get a 600 px thumbnail. Videos are not transcoded: they must be MP4, MOV or WebM, at most 50 MB and 60 seconds, and over-limit files are refused before upload with the limit stated.
- Files go straight from the browser to the private `media` bucket, and pages show them through signed URLs that expire after one hour. Nothing is public.
- The free Supabase plan has 1 GB of storage. **Settings → Admin** shows how much is used, and new uploads are refused past 900 MB.

**The wall.** Each post puts its first photo and a caption on the wall. Admins can reorder, resize, tilt, pin, add and remove pieces at `/wall/edit`, with a live preview, and **Shuffle** works without any AI.

**Claude's help (optional).** With Hopscotch configured, admins get **Let Claude arrange** (a preview that saves only when you confirm; pinned pieces never move), **Suggest blurbs**, and authors get **Shorten** and a separate, confirmed **Rewrite** on the post form. Claude may only abbreviate what people wrote: every note, caption and shortened sentence is checked on the server against the original, and anything that isn't an exact excerpt is thrown away. Claude's curation only ever receives text and media metadata, never images or video. (The one picture Claude ever sees is a calendar screenshot a member chooses to read in; see Screenshot import below. Post photos, videos, profile photos and home locations are never sent.) Each call counts against the same daily cap as the chat assistant. Set `HOPSCOTCH_CURATION_MODEL` to a Claude model ID from the Hopscotch catalog (it falls back to `HOPSCOTCH_MODEL`). Without Hopscotch the page shows "Claude is unavailable right now" and everything else keeps working.

**Trips.** Tahoe (Jan 8 to 10, 2027) and Rio (Mar 21 to 28, 2027) are created by the migration; trip planners add more at `/trips/new`. Everyone is invited to every trip and can opt out. Itinerary and lodging times use the trip's own time zone and are never converted; travel times are shown exactly as typed and labelled local time. A trip is past once its end date has gone by in its own zone, or when a trip planner archives it; past trips are read-only for members.

**Approvals.** A member's change to a trip's name, dates, summary, lodging, itinerary or good-to-know items is a suggestion: its author sees it in a dashed outline with Withdraw, and trip planners review it at `/trips/review` with old and new values side by side. A trip planner's own edits apply at once. Going or not going, your own travel row, adding ideas and voting never need approval. There are no notifications; planners see a count on the Trips menu and a banner on the trip page.

**Planning meetings.** A plan can be tagged "For a trip". The trip page lists its planning meetings, and the plan's WhatsApp message gets a "For: <trip>" line. The assistant has a `get_trips` tool and can draft trip meetings.

## The group calendar, photos and suggestions

**Group calendar** (the Plan tab, `/schedule`). Free time is drawn as merged tiles: a stretch where the same people are free is one tile, and a new tile starts whenever that set changes. Tiles show up to three faces on desktop and two on phones, plus a "+N" circle. Confirmed plans are solid in their colour; proposed plans are white with a dashed border and a "Needs N more" pill; plans cover the free time under them, and overlapping plans cascade. Controls above the grid turn free time, confirmed plans and proposed plans on or off, set a minimum number of free people (tiles below it fade), and pick which people count. The Week / Day switch, the filters and the slider are remembered on the device (in `localStorage`, key `hangtime.groupCalendar`). The free-time maths is unchanged: see [`lib/availability.ts`](lib/availability.ts); merging and plan layout live in [`lib/group-blocks.ts`](lib/group-blocks.ts). The same calendar component, in its plans-only form (no free time or controls), is the Overview's "This week's plans". **My schedule** (`/schedule/me`) is the personal side: Manual adjust, Paste link, Upload file, Screenshot.

**Plan colours.** A plan's creator picks one of six colours (`PLAN_COLORS` in [`lib/colors.ts`](lib/colors.ts)); existing plans are terracotta. The colour appears on the calendar, the plan card and the plan page.

**Places.** The map starts with seven default places (CoHo, Coupa Cafe, Green Library, Law School terrace, Law Library, Blue Bottle, The Treehouse), which admins can edit or delete. When making a plan you can choose a friend's home pin under **Friends' places**; the plan then reads "<Name>'s place".

**Place search.** When adding a place or setting a home pin, **Search for a place** looks up an address or name. It runs only on Enter or the Search button, never while typing. The browser never talks to the search service: it calls `/api/geocode` (members only), which asks OpenStreetMap's **Nominatim** (or whatever `GEOCODER_URL` points to) on the server. Requests are limited to one per second, identified with `GEOCODER_USER_AGENT`, cached for 24 hours, and each member gets 30 searches a day (`bump_geocode_usage()`). Results show the "© OpenStreetMap contributors" credit. Please keep within [Nominatim's usage policy](https://operations.osmfoundation.org/policies/nominatim/); the one-second queue and cache are held in memory per server instance, so on serverless hosting they are best-effort, and heavy use should move to your own or a paid geocoder by changing `GEOCODER_URL` (all provider-specific code is in [`lib/geocode-core.ts`](lib/geocode-core.ts) and [`lib/geocode.ts`](lib/geocode.ts)).

**Profile photos.** In **Settings → Profile photo** a member can upload, change or remove a photo (JPEG, PNG or WebP). It is cropped to a square and resized to 256 px in the browser, then stored privately at `avatars/{your user id}/` in the `media` bucket; only its owner can write or delete there, and pages show it through signed URLs. Without a photo, or if the image fails to load, the coloured initial shows instead. Photos don't count toward the storage meter.

**Suggestions.** Anyone can send an idea from the small "Got an idea for Hangtime?" box at the bottom of **Home**. They see their own, with a status (New, Planned, Done, Resolved, Not now) and any reply, under **Your suggestions** on their account page (`/settings#suggestions`), and can delete one while it is New. (`/suggestions` redirects there.) Admins read all of them at **Settings → Suggestions inbox** (`/settings/suggestions`), filter by status, set a status and a reply of up to 300 characters, or delete one; **Done!** and **Resolved** save at once (Done! replies "Done!" unless a reply was typed; Resolved leaves the reply as it is). The avatar shows a dot while any are New. This is enforced by row-level security on the `suggestions` table, not just by the pages.

**Scrapbook** (`/scrapbook`). Every visible post in one long scroll, newest first (by the day it happened, then when it was posted) under month headings, ten at a time with keyset paging; the next ten load as you near the end, with a "Show older" button as a fallback. Photos show their 600 px thumbnails and videos never autoplay. A post can be tagged to a trip (the post form's optional **Trip** select, or `/posts/new?trip=<slug>`), and `/scrapbook?trip=<slug>` shows only that trip's posts. Home's collage is now "Scrapbook highlights" (at most 40 pieces) with a link to the whole scrapbook.

**Trips page** (`/trips`). Upcoming trips are large cards (cover, countdown, who is going, next planning meeting, and lodging / travel / ideas chips); past trips sit in an "Archived" box with a link to their scrapbook posts, and trip planners also get "Open" on each row. Trip planners can add or change a trip's cover photo on the trip's page: it is resized in the browser (1,200 px wide JPEG plus a 200 px thumbnail), stored privately under `trips/{trip id}/` in the `media` bucket, set through the planner-only `set_trip_cover` function, and counted by the storage meter.

## Screenshot import, map photos and the place picker

**Screenshot import** (My schedule → **Screenshot**, `/schedule/me?tab=screenshot`). A member chooses, pastes or drops a screenshot of a week view or a class list. The browser scales it to at most 2,000 px on its long edge as a JPEG at 85% (smaller only if it would not fit the request), and `POST /api/schedule-from-image` (members only) sends it to the Hopscotch model set in `HOPSCOTCH_VISION_MODEL` with one request, asking for structured output that is validated with zod. **The picture is read once and never stored**: it is not written to storage or the database, and nothing about it is logged. Each screenshot counts as one message toward the daily cap shared with the chat assistant. Nothing is saved until the member reviews the result: they can fix any day, time or label, remove a block, mark blocks "Just this week" (picking the week; past weeks can't be chosen), and choose to replace their weekly schedule instead of adding to it. **Approve all** adds weekly blocks to the weekly schedule (merging overlaps and keeping existing labels) and just-this-week blocks to that week's dated times; dated busy times are never removed. Times are rounded to the 30-minute grid (start down, end up) and clipped to 8 AM to midnight, with a warning for anything left out. The prompt, output schema and clean-up are in [`lib/schedule-from-image.ts`](lib/schedule-from-image.ts); the review rules are in [`lib/schedule-import.ts`](lib/schedule-import.ts). Vercel limits a request body to 4.5 MB, so the browser keeps the upload under about 3.3 MB.

**Photos on map pins.** A friend's home pin shows their profile photo (a 34 px circle), or their coloured initial when they have none or the photo fails to load (each link is checked once after the map opens). The map refreshes its data every 50 minutes so the signed photo links don't expire under it. The plan page's mini-map shows the same pin for a plan at a friend's place, and the pick map shows your current pin while you set your home.

**Place picker.** The plan form's place list and "Use a custom location" toggle are one **Where** box: type to filter map places and friends' places together (ignoring case and accents), pick one, or use the text exactly as typed (Enter does that when nothing is highlighted). A typed location that isn't on the map can optionally be added with **Add to map**, which opens the add-place flow in a sheet without leaving the plan. The plan's stored location fields are unchanged.

**Place categories.** A place can have up to eight categories; the first one chosen is the main category and sets the map icon. The map's category filter shows a place when any of its categories is on, place cards and the picker list them all, and the chatbot's place search matches and returns every category.

## Onboarding, new places from plans, map favourites and the date picker

**Onboarding** (`/welcome/...`). Joining asks only for the invite code (the profile starts with the person's first name from sign-in, else the start of their email, else "Friend"; where they were headed is kept in the `hangtime_after_welcome` cookie). Until `profiles.onboarded_at` is set, `requireMember` sends them to `/welcome`: Name, Photo, Home pin, the calendar stage (pick a source, a how-to page for Google, Apple, Outlook, Screenshot or Paint my week, then Calendar added), a three-card tour, and Done, whose buttons call `finishOnboarding`. Every step after the name has a Skip that moves on to the next stage. The how-to copy lives in `lib/calendar/how-to.ts` and is shared with Settings.

**New places from confirmed plans.** On a confirmed plan whose location was typed in, the plan's creator sees "Add {place} to the map?" (a server-side search, inside Suspense so the page never waits for it), with other matches, drop-a-pin and "Don't add it". A match within 75 m of an existing place is linked rather than copied; the toast's Undo can delete a place only if the flow made it, it is under 10 minutes old and nothing else uses it.

**Map favourites.** The nine places with the most hangs in the last 90 days (confirmed plans with a place, plus standalone posts with a place) get a gold (1 to 3), silver (4 to 6) or bronze (7 to 9) star; ties go to the most recent hang, then the name. See `lib/places-rank.ts`. The Favourites chip shows only starred places.

**Date picker.** Tapping the date on the group calendar opens a month: tap a week in week view, a day in day view. Plan dots come from the `getPlanDays` action; everything uses Pacific date keys.

## Tide Poster, trip costs and Scrapbook reactions

Migration **`0012_trip_costs_reactions.sql`** adds `trips.currency`, `trip_expenses`, `trip_expense_shares`, `trip_settlements` and `post_reactions`. It is additive and safe to run twice.

**The look.** The tokens in `app/globals.css` keep their names and now hold the Tide Poster values (sand page, shell cards, deep sea ink, sea teal, coral, sunshine, palm). Fonts are Fredoka (headings, buttons, labels; never body text or under 13 px) and Nunito (everything else), with Caveat kept for the Scrapbook's handwriting. Shared parts: outlined cards with a sand under-shadow, the teal button with its coral offset shadow (`components/ui/button.tsx`), segmented controls and chips, `.section-label` + `WaveMark`, the camp `Patch`, and the `PosterStrip` behind the Plan title. Plan colours in `lib/colors.ts` have an `onSolid` text colour (never white on coral). Two small departures that keep text readable: text on coral is `#0C3643` (a shade darker than deep sea, 4.59:1 instead of 4.28:1) and small teal text and links use `--link` (`#0A6B7A`), because plain sea teal is 4.5:1 on the page but 4.0:1 on sand.

**Home.** The poster (`components/home/PosterHeader.tsx`) carries the wordmark, the account button and Greeting C: the date pill and a white greeting with a navy drop shadow, "Good morning/afternoon/evening" by Pacific hour. Under it: how many friends are free tonight (free for two hours in a row between 5 PM and midnight, using the same availability rules as the group calendar) and today's sunset at the group's map centre, from `suncalc` (`lib/sun.ts`, `lib/home-header.ts`).

**Trip costs.** One ledger per trip (`components/trips/CostsSection.tsx`): who paid, how much, and who it is split between (everyone going by default, shares always add up to the cent). Money is whole cents everywhere (`lib/money.ts`). "Settle up" finds the fewest payments (`lib/trips/settle.ts`: an exact subset search over zero-sum groups for up to 16 people, one group beyond that). Writes go only through the database functions, which re-check who may do what. Costs stay open after a trip ends; on an *archived* trip adding, editing and deleting expenses are hidden but "Mark paid" still works. A member who appears in an expense or payment can't be removed until it is deleted (the foreign keys are `on delete restrict`).

**Reactions.** Five emoji (`lib/reactions.ts` is the one list the database check, the buttons and the curation share) on every post and Scrapbook cluster, a who-reacted sheet, and a Home wall badge from three reactions. Counts load in one grouped query per page. "Let Claude arrange" gets each post's reaction count (never who) and, when there are more than 30 posts, a score (`reactions x 2` plus a recency bonus) picks the 30 to send.

## Calendar import

Members can skip painting their week by importing a Google, Outlook or Apple calendar (My schedule).

- **Paste a link** (recommended): a Google "Secret address in iCal format", an Outlook published ICS link, or an Apple public-calendar `webcal://` link. It **updates itself**.
- **Upload a file**: an `.ics` export. A one-time snapshot; upload again to refresh. Big exports are shrunk in the browser first (finished one-off events are dropped) to fit Vercel's 4.5 MB request limit.

Imported events become one-off busy times for the **next 8 weeks**, stored in `conflicts` with `source = 'import'`. They are replaced on every refresh and removed when the calendar is disconnected. Hand-painted weekly blocks and hand-added conflicts are never touched. All-day events, events marked free, cancelled events and events the owner declined are ignored. Event titles are optional and, like everything else, hidden from friends unless the owner turns on "Show what I'm busy with".

**How links stay fresh:** when any member opens the app, links nobody has tried in the last 30 minutes are re-read in the background; a daily Vercel cron (`vercel.json`) covers quiet days; and each calendar has a Refresh button. (Vercel's free Hobby plan only allows cron once a day, which is why the refresh-on-open exists.) After 5 failures in a row auto-refresh pauses for that calendar until its owner presses Refresh.

**Security:** calendar links are bearer secrets, so they are AES-256-GCM encrypted with `CALENDAR_ENCRYPTION_KEY` before they reach the database and are never sent to the browser. Only calendar providers' hosts (Google, Outlook, iCloud) are allowed, over HTTPS, with every redirect re-checked and time and size capped. Background refresh runs without the Supabase service-role key: the app holds one random `CRON_SECRET`, only its SHA-256 hash is stored in the database (`sync_config`), and three `SECURITY DEFINER` functions (`sync_list_due`, `sync_apply`, `sync_fail`) are the entire privileged surface; without the secret they raise `forbidden`.

**One-time setup** (after running `0002_calendar_imports.sql`):

```bash
openssl rand -base64 32          # -> CALENDAR_ENCRYPTION_KEY
SECRET=$(openssl rand -hex 32)   # -> CRON_SECRET
printf '%s' "$SECRET" | shasum -a 256 | cut -d' ' -f1   # the hash for the next step
```

```sql
insert into sync_config (id, secret_hash) values (1, '<the hash>')
on conflict (id) do update set secret_hash = excluded.secret_hash;
```

Set both variables in Vercel and redeploy. Limitations: events with "floating" times (no time zone) are read in the server's time zone, and declined events are only recognised when the calendar's owner address is in the file.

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
