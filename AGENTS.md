## HAIPAC project instructions

- Read `.github/DEPLOYMENT_GUIDE.md` before any publication, Firebase configuration or change to an ecosystem integration.
- The approved architecture is a static HTML/CSS/JavaScript frontend on Firebase Hosting with Firebase project `haipac-7e19d` providing Auth, Firestore, Storage and Cloud Functions. GitHub hosts source and workflows; do not publish this commercial logistics service with GitHub Pages or Vercel.
- Static frontend source lives in `site/`; `npm run build` packages it to `dist/`. The API source lives in `functions/` and builds into the `haipac-api` Firebase codebase. The email scheduler is built from `functions/src/email-index.ts` into the separate `email-functions/` `haipac-email` codebase. Hosting rewrites `/api/**` to function `api` in `us-east4`.
- Never use Smart Cut’s Firebase project for HAIPAC data. Use emulators for local backend work and target production explicitly only for an approved deployment.
- Never add secrets or real credentials to code, docs, examples, logs or client bundles. `.env.example` contains names and safe defaults only.
- Keep Firestore/Storage browser rules deny-by-default. Authorize each server API close to the data it accesses.
- No production price is hardcoded. A full, owner-approved versioned rate card and active coverage are required before quotes can succeed.
- Preserve idempotency for signed Smart Cut callbacks and record auditable admin/operations changes.
- The manual beta workflow publishes the static site and only the `haipac-api` codebase to the Firebase Hosting site `haipac-7e19d`. That same Hosting site serves `haipac-7e19d.web.app` and the attached custom domains `www.haipaclogistics.com` and `haipaclogistics.com`; a beta deploy therefore updates the custom-domain website too. Squarespace remains the domain registrar/DNS provider, and its existing mail records must be preserved. The workflow requires the five API secrets, not the Resend key, and must leave email delivery, legal approval and operations readiness disabled.
- The full release workflow requires all production secrets and a verified HAIPAC sender address. Do not enable quotes, reservations, shipments or customer email until the approved tariff, coverage, legal text, operational procedures and provider setup are ready.
- Do not claim production completion without verifying the Firebase Hosting release, Firebase Functions deployment, project, workflow status and public domain.
