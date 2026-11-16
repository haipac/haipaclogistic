# HAIPAC publication and deployment guide

Read this file and the parent Smart Cut Services deployment guide before deployment or changes to any Smart Cut repository:
`../smartcutservices-main-live/.github/DEPLOYMENT_GUIDE.md` (from the repository collection).

## Current deployment target

- Repository: private GitHub repository `smartcutservices/haipac-logistics`, default branch `main`. The initial application commit is pushed; no Vercel project is connected yet.
- Hosting: Vercel with Next.js server functions. Do not use GitHub Pages or Firebase Hosting; HAIPAC requires authenticated server routes.
- Firebase: dedicated project `haipac-7e19d`, under the HAIPAC owner account. Smart Cut’s `smartcutservices-9ce54` project remains separate.
- Public domain intended by the current application: `www.haipaclogistics.com`. Current DNS/production is still served by Squarespace; inspect before any DNS cutover.

## Before the first production deploy

1. Inspect Git status and the exact branch/commit. Preserve every existing change; stage only explicitly reviewed files.
2. Confirm the private repository, owner, branch protections, GitHub/Vercel integration and CI checks. HAIPAC is a commercial service: use a Vercel Pro/team account and verify it can access the private `smartcutservices/haipac-logistics` repository. Vercel documents Hobby as personal/non-commercial. Never expose a Vercel token in the repository.
3. Sign in to Firebase as `haipaclogistics@gmail.com`; confirm project ID `haipac-7e19d`, billing, Firestore region, Auth settings and allowed domains before any write.
   - Create and verify the owner’s Firebase Auth user, then use the guarded `npm run firebase:seed-admin` script with the owner UID and Application Default Credentials in a trusted environment. The script permits only the verified owner in `haipac-7e19d`; sign in again after it sets the initial admin claim. See the repository README for the PowerShell commands. Do not create a service-account key for this bootstrap.
4. Configure a dedicated least-privilege Google service account and Workload Identity Federation for Vercel. Verify the trust condition restricts the correct Vercel organization/project/environment. Do not create or store a long-lived service-account key.
5. Add environment variables individually to Vercel Preview and Production. Keep public Firebase Web configuration separate from server-only variables. Use distinct HMAC, `CRON_SECRET`, delivery-code, encryption and tracking-rate-limit secrets per environment. The production cron invokes `GET /api/v1/internal/process-email-outbox` once per minute; Vercel supplies the `CRON_SECRET` Bearer header. Keep it out of Preview unless preview email delivery is explicitly wired to a safe test provider.
6. Verify the Firebase email-link provider and authorized domain. Verify the Resend sender domain (SPF/DKIM/DMARC) and run delivery checks with non-customer test addresses.
7. Enter the approved communes, dispatch origin and complete tariff as drafts. Recheck examples at each boundary, including upward rounding and the tier selected after rounding. Activate only after owner approval.
8. Review final `/conditions` and `/confidentialite`, retention policy, delivery/incident procedures, support contact and escalation ownership. Set `LEGAL_CONTENT_APPROVED=true` and `OPERATIONS_READY=true` only after these reviews and operational sign-off; production quote, reservation and shipment routes return unavailable until both are set. Search engines remain blocked before those approvals.
9. Deploy a Preview and verify responsive UI, Firebase email-link auth, signed quote, quote outage behavior, claim e-mail, public tracking privacy, account access control, admin roles, delivery code, e-mail retries and no double reservation on repeated payment callbacks using staging data.
10. Link the production domain only after inspecting existing Squarespace content, DNS owner, mailbox records, redirects and a rollback plan. Never repoint DNS implicitly.

## Publication verification

A successful push is not proof of production. After merging to the protected production branch:

- Confirm the Vercel deployment is Ready and its source commit matches the reviewed commit.
- Inspect runtime logs for configuration, auth and outbox errors without copying PII or secrets.
- Verify the deployed commit and HTTPS behavior on the public HAIPAC domain.
- Check `/`, `/robots.txt`, `/sitemap.xml`, `/api/v1/tracking/{known-staging-number}`, sign-in and account. Confirm preview deployments are not indexed.
- Verify a signed quote through Smart Cut staging and one paid-order webhook replay. Confirm exactly one shipment per unit, no browser-originated payment proof, and no duplicate shipments.
- Confirm the Vercel cron is registered in the production deployment and processes the encrypted email outbox using the standard `CRON_SECRET` authorization header.
- Verify the outbox sends and retries, expired claim links fail, wrong-email claims fail, and delivery code is single use.
- Record deployment ID, commit SHA, domain, Firebase project and verification time. Keep rollback instructions and the prior working deployment available.

## Firebase changes

Use the target project explicitly and deploy only reviewed resources. Before any production rules/index deployment, inspect the selected Firebase project in CLI and console. Deploy only the changed `firestore.rules`, `firestore.indexes.json` and/or `storage.rules`. Verify deployed rules and index state in the Firebase console; do not deploy Functions from this repository. HAIPAC business logic runs on Vercel.

Do not declare Firebase initialization complete until Auth provider/domains, database region, WIF identity, rules and indexes are verified in project `haipac-7e19d` while signed in to the owner account.

## Existing Smart Cut components

Integration changes must be separately reviewed in `smartcutservices-main-live`, `smartdashboardvendeur` and `smartcut-backend`. The Smart Cut primary domain remains GitHub Pages, not Firebase Hosting. If any Pages site changes its shared browser library, update `shared-ref.txt` and the Pages workflow ref together. Preserve local worktrees and unrelated modifications.
