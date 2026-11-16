# HAIPAC Logistics

Application HAIPAC Logistics en français : portail public, suivi, espace client, opérations, administration et API serveur pour les intégrations Smart Cut.

## Architecture

- Next.js App Router and TypeScript; the complete application and business API run as Vercel server functions.
- Firebase project `haipac-7e19d` is dedicated to HAIPAC. Firebase Auth handles email-link sign-in; Firebase Admin accesses Firestore only from server routes.
- Firestore and Storage client rules deny all access. The server uses Vercel OIDC and Google Workload Identity Federation; never add a service-account JSON key to this repository.
- Smart Cut’s existing Firebase project remains separate. Its verified payment backend calls HAIPAC with an HMAC-signed server-to-server request.
- HTG is the canonical delivery currency. HAIPAC returns a price only when an active versioned rate card, active dispatch origin and active destination commune are present.
- Every checkout unit is a parcel. Volumetric weight is L × W × H ÷ 6000; billable weight is the greater of real and volumetric weight, with a 1 kg minimum, rounded upward before tariff-band selection.

## Local development

1. Use Node.js 20.9 or newer and npm.
2. Copy `.env.example` to `.env.local`. Keep all values out of Git. The Firebase Web configuration belongs in `NEXT_PUBLIC_FIREBASE_*`; Admin, HMAC, e-mail and encryption values are server-only.
3. Run `npm install` and `npm run dev`.
4. For isolated development, run `npm run firebase:emulators` in another terminal. Keep `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST` and `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` pointed at localhost. Never point a local app at production to test writes.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` are the pre-merge checks. The tariff tests use synthetic amounts only; they do not define production prices.

No live tariff is included in source code. An administrator must enter the approved complete table as a draft, check every zone and boundary, then explicitly activate a new version. The quote endpoint fails closed if any active configuration is missing. Weight rounds upward (2.1 kg becomes 3 kg), and the tariff tier is selected after rounding.

## Routes

### Public and customer

- `POST /api/v1/account` creates an idempotent customer profile and server-assigned CASE.
- `GET /api/v1/communes` returns only the public names/codes of active delivery communes for address selection.
- `GET /api/v1/account` returns the signed-in user’s profile, saved addresses and claimed shipments only.
- `PATCH /api/v1/account/profile`, `GET|POST /api/v1/account/addresses` manage that user’s profile and addresses.
- `POST /api/v1/claims` claims a shipment using its one-time e-mail token and the verified recipient e-mail.
- `GET /api/v1/tracking/{trackingNumber}` returns public status and curated events only. It is rate limited and discloses no address or recipient contact data.

### Smart Cut server integration

- `POST /api/v1/quotes`: HMAC signature, timestamp, replay nonce, idempotency key, verified active coverage, active tariff and immutable quote snapshot.
- `POST /api/v1/integrations/quotes/reserve`: reserves an open quote for the matching Smart Cut order for 20 minutes, with HMAC authentication and idempotency. Paid shipment creation requires this reservation.
- `POST /api/v1/integrations/shipments`: accepts only a signed server request reporting payment as verified, checks the quote/payment timestamp, creates one shipment per quoted parcel, tracking numbers, claim tokens and an encrypted e-mail outbox in a single Firestore transaction.
- Sign canonical requests as `v1\nMETHOD\nPATH\nTIMESTAMP\nNONCE\nSHA256(rawBody)` using `SMARTCUT_HMAC_SECRET`. Send headers `x-haipac-timestamp`, `x-haipac-nonce`, `x-haipac-signature`, plus an `Idempotency-Key`. Create different 32-byte-or-longer secrets for each environment.

Only the Smart Cut payment backend may call these routes. Browser checkout data and browser payment callbacks are never payment proof. HAIPAC fees are accepted only when the Smart Cut checkout currency is HTG.

### Operations and administration

- Operations endpoints authenticate Firebase ID tokens and require `haipacRole=operations` or `admin`.
- Admin endpoints require `haipacRole=admin`; initial owner bootstrap is guarded by `scripts/seed-admin.ts`, which accepts only the verified owner `haipaclogistics@gmail.com` in project `haipac-7e19d`.
- Delivery codes are hashed in Firestore, sent through the encrypted outbox and checked server-side. Status changes are audited and constrained by a transition table.
- Claim-token e-mail content is encrypted in the outbox. Configure a 32-byte base64 `CLAIM_TOKEN_ENCRYPTION_KEY` and verify the sender domain before enabling order creation.

One-time owner bootstrap: create the Firebase Auth user for `haipaclogistics@gmail.com`, complete email verification, and copy that user’s UID from the Auth console. Use a trusted environment authenticated to the HAIPAC Google account with Application Default Credentials: Google Cloud Shell can use its signed-in session, or a local workstation can run `gcloud auth application-default login` and complete the official Google sign-in as the owner. Then, from the repository root in Windows PowerShell:

```powershell
$env:FIREBASE_PROJECT_ID = 'haipac-7e19d'
$env:INITIAL_ADMIN_UID = '<UID of the verified HAIPAC owner>'
npm ci
npm run firebase:seed-admin
```

The script refuses another project, UID or unverified owner. After it succeeds, sign out and back in so Firebase issues a token with the new `haipacRole=admin` claim. Never put the UID or credentials in Git or send them in chat.

## Required production configuration

See `.github/DEPLOYMENT_GUIDE.md` for the full sequence. Production remains closed until all of these are verified: access to the Firebase project from `haipaclogistics@gmail.com`; Firebase Auth email-link provider and authorized domain; Firestore region, rules and indexes; Vercel Pro/team project and production domain; Google Workload Identity Federation and least-privilege service account; HMAC exchange with Smart Cut backend; owner-approved complete tariff and active commune coverage; verified e-mail sender and production cron; tracking rate-limit protection; legal text and operating procedures; Smart Cut checkout, payment callback, seller package dimensions and receipt integration. Quote, reservation and shipment routes also fail closed in production until `LEGAL_CONTENT_APPROVED` and `OPERATIONS_READY` are explicitly set to `true`.

The Vercel account was not created during local implementation. HAIPAC is a commercial service, so create a Vercel Pro/team account and verify its GitHub access before connecting the private `smartcutservices/haipac-logistics` repository. Vercel describes Hobby as a personal, non-commercial plan. `haipaclogistics.com` currently resolves to the existing Squarespace site. Do not claim a production launch or change DNS until the Vercel project, current site and domain ownership are confirmed and the deployed commit and public domain are verified.

The production deployment defines a Vercel Cron Job in `vercel.json` that calls `GET /api/v1/internal/process-email-outbox` each minute. Set Vercel's `CRON_SECRET` (at least 32 random bytes) in Production; Vercel sends it as a Bearer token. The route processes a small batch and retries transient email failures. Keep preview environments separate and do not enable legal/operations readiness flags before approval.

## Security notes

- Do not place credentials, real keys, HMAC values, bearer tokens, delivery codes or private user data in Git, client bundles, logs, PRs or screenshots.
- The Firebase browser API key is public configuration; it is not an authorization mechanism. Auth, server IAM and deny-by-default rules remain required.
- Never trust product price, dimensions, weight, destination, quote amount, order status or payment proof supplied by a browser. Smart Cut’s server must load the product and order as authoritative data before calling HAIPAC.
- Do not make production writes while the Firebase project, service account, tariff, zone coverage, e-mail domain and operating roles are still being configured.
