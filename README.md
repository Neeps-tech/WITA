# WITA Website

## Local setup
1. Install dependencies:
   - `npm install`
2. Copy env template:
   - `cp .env.example .env.local`
3. Start dev server:
   - `npm run dev:clean`

Note:
- The project is tested on Node 22 LTS.
- On newer Node versions (for example Node 26), startup now warns but still continues.

## Database (Supabase)
All site data (news, events, gallery, contact messages, newsletter subscribers) is stored in
Supabase Postgres, and gallery images in Supabase Storage. The API routes talk to Supabase
server-side with the service-role key; the browser never touches the database directly.

One-time setup:
1. Create a free project at https://supabase.com.
2. In the dashboard, open **SQL Editor → New query**, paste the contents of
   `supabase/schema.sql`, and click **Run**. This creates the tables, locks them down with
   Row Level Security, and creates the public `gallery` storage bucket.
3. From **Project Settings → API**, copy the Project URL and the `service_role` key into
   `.env.local` as `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
4. Import the existing content from `data/*.json`:
   - `npm run db:seed`
5. Add the same two variables in Netlify: **Site configuration → Environment variables**.

Local fallback: if the Supabase variables are not set, local dev reads and writes the
`data/*.json` files instead. In production that fallback refuses writes (Netlify's filesystem
doesn't persist), and the admin **API Health** panel shows the Database check as down.

Code layout:
- `src/lib/supabase.js` – server-only Supabase client
- `src/lib/db.js` – table gateway (Supabase or JSON fallback, camelCase ↔ snake_case)
- `src/lib/*-store.js` – validation and business rules per resource

## Analytics
The site records its own cookieless page views (no third-party service, no cookie banner needed):
- A small tracker (`src/components/PageviewTracker.jsx`) sends one beacon per page view to `POST /api/track`.
- Rows go to the `page_views` table: path, referring site, country (from Netlify's geo header),
  device and browser. Unique visitors are counted with a one-way hash of a daily salt + IP + user
  agent, so no IP addresses or cookies are stored and the same person counts once per day.
- Bots, `/admin` pages and `localhost` traffic are ignored (set `WITA_TRACK_LOCALHOST=1` to test locally).
- The admin **Overview** shows visitors, page views, conversions, a traffic chart, top pages,
  sources, countries, devices and browsers for 7, 30 or 90 days (`GET /api/admin/analytics`).

## Admin dashboard
The admin portal (`/admin/dashboard`) has a sidebar with:
- **Overview**: website analytics + latest messages
- **Messages**: contact form submissions (search, reply by email, CSV export)
- **Subscribers**: newsletter list (search, copy emails, CSV export)
- **News, Events, Gallery**: create, edit, delete
- **Account**: change password, sign out of all devices
- **Team**: owners invite/remove admins
- **Activity log**: sign-ins, failed attempts, security events and content changes
- **System status**: live health checks

## Admin sign-in & security
Admins sign in with email + password checked by **Supabase Auth**. To get in, an account must be a
**confirmed** Supabase user **and** be on the admin roster:
- **Owners**: emails in `WITA_ADMIN_EMAILS` (can only be changed in the site config).
- **Admins**: added by an owner on the **Team** page (stored in the `admin_users` table). They get an
  email with a link to set their password. Owners can re-send it or remove access.

How it works:
- Sessions are signed next-auth cookies that last 8 hours. Every admin request re-checks the roster and
  a per-admin session version, so removing someone, changing/resetting a password or using
  **Sign out of all devices** ends existing sessions immediately.
- **Forgot password** (`/admin/forgot-password`) emails a Supabase reset link to
  `/admin/reset-password`. It answers the same way for any email and sends at most 3 per hour.
- Passwords need 12+ characters, three character types, and can't contain the email address.
- **Lockout**: 5 failed sign-ins for an email or IP lock sign-in for 15 minutes.
- Every security event and content change is written to `admin_audit_log` (shown on **Activity log**).
- Security headers are set for the whole site (frame blocking, HSTS, nosniff, referrer and permissions
  policies). Admin pages and APIs are also `noindex` and `no-store`.
- Google sign-in is optional: it only appears when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

Supabase Auth settings this relies on (**Authentication → URL Configuration / Sign In / Providers**):
- **Site URL**: the live site address (currently `https://phenomenal-babka-c3854f.netlify.app`;
  change it when the custom domain points to Netlify).
- **Redirect URLs**: the live site, `https://*--phenomenal-babka-c3854f.netlify.app/**` (deploy previews)
  and the localhost ports you develop on, each ending in `/**`.
- **Allow new users to sign up**: off.
- **Emails**: Supabase's built-in sender only delivers to members of your Supabase team and only a few
  per hour. Set up custom SMTP (**Authentication → Emails → SMTP Settings**) before inviting other admins.

## Localhost bypass (temporary)
If you need to work locally before sign-in is configured, you can bypass admin auth checks only in local dev:
- Set `WITA_DEV_BYPASS_ADMIN=1` in `.env.local`
- Keep `NEXTAUTH_URL` on localhost (for example `http://localhost:3000`)

Safety guard:
- Bypass is automatically disabled in production (`NODE_ENV=production`)
- Bypass only activates when `NEXTAUTH_URL` points to localhost

## Required environment variables
Set these in `.env.local`:
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (the project's secret key, `sb_secret_...`)
- `WITA_ADMIN_EMAILS` (comma-separated admin emails)

Optional (Google sign-in):
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`

Example:
- `WITA_ADMIN_EMAILS=admin@womenintourismafrica.com,ops@womenintourismafrica.com`

## Google OAuth callback URL (optional)
Only needed if you enable Google sign-in. In Google Cloud Console, add:
- `http://localhost:3000/api/auth/callback/google`

Production example:
- `https://your-domain.com/api/auth/callback/google`
