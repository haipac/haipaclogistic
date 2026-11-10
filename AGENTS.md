<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## HAIPAC project instructions

- Read `.github/DEPLOYMENT_GUIDE.md` before any publication, Firebase configuration or change to an ecosystem integration.
- Keep HAIPAC on Vercel and Firebase project `haipac-7e19d`; never use Smart Cut’s Firebase project for HAIPAC data.
- Never add secrets or real credentials to code, docs, examples, logs or client bundles. `.env.example` contains names and safe defaults only.
- Keep Firestore/Storage browser rules deny-by-default. Authorize each server API close to the data it accesses.
- No production price is hardcoded. A full, owner-approved versioned rate card and active coverage are required before quotes can succeed.
- Preserve idempotency for signed Smart Cut callbacks and record auditable admin/operations changes.
- Do not claim production completion without verifying the actual Vercel commit, Firebase project, deployment status and public domain.
