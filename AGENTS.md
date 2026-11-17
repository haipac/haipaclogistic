## HAIPAC project instructions

- Read `.github/DEPLOYMENT_GUIDE.md` before any publication, Firebase configuration or change to an ecosystem integration.
- Target architecture is a static HTML/CSS/JavaScript frontend on Firebase Hosting with Firebase project `haipac-7e19d` providing Auth, Firestore, Storage and Cloud Functions. GitHub hosts source and workflows; do not publish this commercial logistics service with GitHub Pages.
- Static frontend source lives in `site/`; `npm run build` packages it to `dist/`. Cloud Functions live in `functions/`; Hosting rewrites `/api/**` to function `api` in `us-east4`.
- Never use Smart Cut’s Firebase project for HAIPAC data. Use emulators for local backend work and target production explicitly only for an approved deployment.
- Never add secrets or real credentials to code, docs, examples, logs or client bundles. `.env.example` contains names and safe defaults only.
- Keep Firestore/Storage browser rules deny-by-default. Authorize each server API close to the data it accesses.
- No production price is hardcoded. A full, owner-approved versioned rate card and active coverage are required before quotes can succeed.
- Preserve idempotency for signed Smart Cut callbacks and record auditable admin/operations changes.
- Do not claim production completion without verifying the Firebase Hosting release, Firebase Functions deployment, project, workflow status and public domain.
