# Clover

Clover is a test/demo platform for offchain peer-to-peer investment in small agro businesses.
Farmers list opportunities; investors send offers with their own terms; the two sides negotiate with
messages until the terms are accepted or the offer is rejected. Money in negotiation is held in
escrow and returned to the investor's available balance if the farmer rejects.

## Stack

- Next.js 14 (App Router), TypeScript, Tailwind CSS v4, shadcn-style components
- Supabase Auth (email + password) and Postgres with Row Level Security
- Paystack sandbox for wallet deposits and payout transfers
- Animated light-amber aurora shader background

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in the Supabase URL/keys. A Paystack **test** secret
   key is already present in `.env.local` (that file is gitignored).

3. Apply both database migrations in the Supabase SQL editor, or with the CLI:

   ```bash
   npx supabase db push
   ```

   - `supabase/migrations/20260101000000_initial.sql` — core tables, RLS, money RPCs
   - `supabase/migrations/20260102000000_offers.sql` — offers, messages, mediation balances

   If you already applied an older version of the first migration, run
   `supabase/fixes/001_fix_handle_new_user.sql` once to repair the signup trigger. The app's
   signup endpoint works without it, but the demo seeder needs the corrected trigger.

4. Start the app:

   ```bash
   npm run dev
   ```

5. Seed demo farmers, investors, opportunities, investments and negotiations:

   ```bash
   npm run seed
   ```

   The script prints the demo logins. Sign in, and the home page will show the seeded opportunities.

6. Paystack URLs for localhost:

   - **Transaction callback** (set per transaction by the app):
     `http://localhost:3000/api/paystack/callback?reference=<reference>`
   - **Webhook** (register in the Paystack dashboard): `http://localhost:3000/api/paystack/webhook`

   Paystack cannot reach `localhost` webhooks from its servers. For local webhook testing, tunnel
   port 3000 (for example with `ngrok http 3000`) and register
   `https://<your-tunnel>/api/paystack/webhook`. Deposits still work through the callback alone.

7. Promote a user to admin (optional) in the Supabase SQL editor:

   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

## Key flows

1. **Sign up** — pick farmer or investor first; the rest of the form changes to match that account
   type. KYC fields are typed and validated (phone, DOB calendar, bank details, government ID).
   For this test site the account is confirmed server-side immediately — no verification email is
   sent and no inbox step is required.
2. **Sign in** — email/password with Supabase Auth; successful sign-in lands on the home page with
   all active opportunities.
3. **Deposit** — the `+` next to the wallet balance in the navbar opens Paystack checkout.
4. **Send an offer** — an investor can change the amount, equity/gain, and duration the farmer
   asked for, and must include a message. The money moves from available balance into escrow and
   appears as "in mediation".
5. **Negotiate** — the farmer can accept, adjust terms with a message, or reject. Either side can
   counter while the negotiation is open. Rejecting ends it and returns the funds to the investor's
   available balance.
6. **Portfolio** — investors see the opportunities they funded and offers they sent; farmers see
   their listings, who invested, and how much.
7. **Admin** — review KYC and listings, inspect investments and offers, resolve disputes, and run
   payouts.

## Mobile experience

The app is mobile-first. On screens below the `lg` breakpoint, the dashboard shows a compact
investor home, the sidebar is replaced by a fixed emerald bottom navigation bar (Home, Invest,
Wishlist, Wallet, Profile), and forms use pill inputs with soft shadows over the persistent white
aurora background. The desktop layouts remain available at larger widths.

Signup runs as a five-stage mobile flow: account type, personal information, credentials, identity
verification, and terms, followed by an automatic welcome transition into the dashboard. Demo
opportunities live in `lib/mock/opportunities.ts` and are clearly labelled as illustrative.

## Commands

```bash
npm run dev        # development server
npm run build      # production build
npm run typecheck  # TypeScript check
npm run seed       # seed demo data
```
