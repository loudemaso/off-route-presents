<!-- Current uploader access: Netlify team session only. Identity sections below document optional account pages, not an upload prerequisite. -->
# Private media uploader — protected branch staging

The code is deployed on `feature/gallery` only. **No live intake has been activated, no reset email sent, and no Notion row, invitation, global Identity setting, production variable/store or production deployment changed.** Lou is the first intended uploader; do not invite Brie in this round.

## Existing Media destination (Lou's selected mode)

Set `MEDIA_UPLOAD_MODE=active-media-drafts` explicitly to select the existing Off Route Presents sources, verified read-only in Notion on 2026-12-06:

| Source | Fixed data source ID |
| --- | --- |
| Media | `42d27987-1128-8191-877a-000bee6a2fef` |
| Artists | `41d27987-1128-808d-ad88-000bf5cc8e34` |
| Events | `41d27987-1128-80e9-abab-000b80711202` |
| Posts | `41d27987-1128-8044-8361-000b549a7527` |

No duplicate table is required. IDs are pinned in `media-intake-policy.mjs`; browser input and source environment variables cannot choose another active destination. Lou explicitly authorized reuse of the production publisher’s Notion integration. The protected feature/gallery deployment now defaults to active Media intake and reads the existing server-side NOTION_TOKEN when no separate MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN is supplied. No token is bundled, returned to the browser, logged or committed. A dedicated token remains optional. Explicit isolated-test configuration still uses its isolated token and never falls back.

The Notion client is constrained to POST queries on those sources (Import ID hash lookup in Media, Published relation choices in the other three), new single-part image uploads owned by that request, sending those bytes, and creating a new page in the exact Media source with `Status=Draft`. A create must use that request's uploaded bytes/hash and its validated related IDs. Existing-page updates/deletes, schema edits, arbitrary source queries, external URL imports and Published status are rejected. The uploader cannot publish or edit an existing record. An exact duplicate remains unchanged; differing relations or credit return a conflict instead of adding/replacing links.

The publisher on main at `6e1e629a0fe1cd5dc2789372269d5751b998a6c8` checks for Published before preparing/loading media or generating defaults. A new Draft produces no public item. Fake integration tests drive an active-ID Draft through the current publisher and public catalog and verify no media loading, default writes or gallery exposure. No real active-table write was used to prove this. Notion may maintain its normal reciprocal relation backlinks; the uploader sends no PATCH to existing pages.

## Owner activation — not performed

1. Keep existing Netlify team protection. The uploader now uses the verified Netlify team session directly; no separate website Identity login or role is required. Do not loosen protection, change global Identity settings or upgrade a plan as part of this change.
2. Use the existing publisher integration, as Lou authorized. It must already have access to Media and its related sources plus permission to attach files and create pages. Do not change its permissions silently.
3. Ensure the existing NOTION_TOKEN is available to Functions for the exact feature/gallery branch, preserving its production value and scopes. No MEDIA_UPLOAD_MODE is required for this specific trusted branch unless explicitly overriding the default. Never paste the token into chat or Git.
4. Owner verification of credential/configuration availability remains pending. The connector's environment-variable read returns secret-bearing values rather than a metadata-only list and was blocked by approval review. Its write schema has a generic `branch` context but no explicit branch-name parameter, so it is not used to configure this branch. Use the supported dashboard UI for an exact branch value. No existing narrow credential or credential permissions were assumed verified.
5. Lou only needs the existing Netlify team login. No Identity invitation, role, password reset or MEDIA_UPLOAD_IDENTITY_READY setting is needed for intake. Existing Identity accounts and settings are left unchanged.
6. Redeploy feature/gallery, then perform a separately approved small real pilot: one synthetic photo, exact duplicate, changed duplicate relations, invalid/>3 MB file, and transient failure. Check actual Upload attachment, Draft status, one item per hash, correct relations and no publication. Do not automatically publish test uploads. This is the remaining live-write verification step, not completed by a ready build.

## Identity password recovery before intake activation

The account forms work even while the uploader connection is missing and file controls are disabled. On the separate `/reset-password/` route (optional; no longer needed for uploads), Lou can expand **Forgot password?**, enter his own Identity account email and submit **Send reset email**. Only that user action calls the official `@netlify/identity` requestPasswordRecovery method; no email is sent on page load. Default templates use the configured project's ConfirmationURL and token fragment. Lou's dashboard-generated email was observed to land on the public homepage, which has no callback form; this change does not touch that homepage.

The installed supported SDK (2.0.1) exposes requestPasswordRecovery(email) with **no redirect argument**. A custom branch redirect cannot be promised from that method. No undocumented redirect_to API, custom email template, global SiteURL change or paid upgrade was added. The exact allowlisted account callback is:

`https://feature-gallery--off-route-presents.netlify.app/reset-password/`

If a fresh email opens the production homepage, **Lou alone** can keep its recovery fragment in his own address bar, replace only the URL before `#` with the fixed callback above, and press Enter. Do not give the link/token to an agent or put it in a query string. If team protection interrupts the visit, complete that sign-in first, then reopen the fresh email and repeat locally. If expired, request a fresh email; Netlify limits recovery mail to one per user per 15 minutes.

On the allowlisted page, handleAuthCallback runs before any intake readiness check. A recovery callback displays **Choose a new password** with password and confirmation fields, even with no uploader token or role. Lou enters/submits it himself; updateUser receives only the password, never roles or app metadata. The SDK clears the hash as part of callback handling. No application storage/log persists a link or token. Invalid/expired callbacks remain closed; finishing recovery never enables uploads by itself. Mock callbacks test this without any real user link, password or outgoing email.

Sources: [Netlify email defaults and limits](https://docs.netlify.com/manage/security/secure-access-to-sites/identity/identity-generated-emails/), [supported SDK recovery](https://www.npmjs.com/package/@netlify/identity), [Notion capabilities](https://developers.notion.com/reference/capabilities), [Notion direct uploads](https://developers.notion.com/guides/data-apis/uploading-small-files).

## Upload and receipt behavior

No public navigation link points to `/media-upload/`. The site-themed form has an accessible multiple-file picker/drop area, optional event/artist/post selections and credit, sequential per-photo progress and retry. Every options/upload/status endpoint requires Netlify’s verified context.user from the existing team protection, and rejects missing or expired sessions. No website Identity role is required. Client claims, user-editable metadata, hostname and hidden links do not authorize access. Write requests must be same-origin. Private responses are no-store/noindex.

Photos are never silently resized. Website transfers accept decoded still JPEG/PNG/WebP bytes up to **3,000,000 bytes (3 MB)**, 40 megapixels and 12,000 pixels per side. Multipart overhead is separately bounded to 16 KB. `media-import.mjs` is shared with the CLI importer, which keeps its 20 MiB local-file allowance and still GIF/AVIF support. CLI jobs must not overlap each other or website intake on the same destination.

Active-mode receipts use private `off-route-media-intake-active-drafts-v1`; isolated-mode receipts use `off-route-media-intake-test-v1`. Neither is the published catalog store. Receipts contain source/hash keys, hashed account ID, phase and timestamp; no image bytes, token or email. Conditional claims prevent concurrent duplicate creates, and status is owner-scoped. Failures before page creation can be retried. An ambiguous create retains a reconciliation lock rather than blindly creating twice; a later import checks Notion's durable hash first. Reconcile uncertain receipts before clearing anything. Remove resolved test receipts after the pilot (target within 30 days); no automatic deletion job was added.

## Deployment boundary and isolated tests

The build bundles non-secret branch/context/site/deploy/commit metadata into Functions because BRANCH and CONTEXT are not runtime variables. Both page/API require the exact project's feature/gallery Branch Deploy artifact and runtime branch-deploy context; contradictory deploy/site IDs are denied. Stable and immutable URLs route to their own artifacts; authenticated page responses carry X-Intake-Commit. Missing activation configuration shows a disabled setup shell. Other branches, production and unknown context return 404. A ready build does not replace authenticated HTTP verification.

Optional `MEDIA_UPLOAD_MODE=isolated-test` retains the prior test-only mode with `MEDIA_UPLOAD_TEST_ENABLED=isolated`, `MEDIA_UPLOAD_TEST_NOTION_TOKEN`, and `MEDIA_UPLOAD_TEST_SOURCES` JSON. Those sources must be distinct from all known active IDs, and the test credential must be separate. Automated tests inject fake Identity, Notion and stores; no duplicate live table or live credential is required for them. Active mode never falls back to isolated mode on invalid configuration.

Artists, Events and Posts keep direct Cover Image fields/uploads permanently. Optional Cover Media coexists; neither deployment nor intake renames, clears or removes them.

## Dedicated account pages

Sign-in now lives at /sign-in/ and requesting/completing recovery lives at /reset-password/ on the stable protected feature-gallery branch. Neither page depends on intake configuration or an uploader role. Both retain the strict build/runtime branch guard and outer Netlify protection. Successful login returns only to /media-upload/; no arbitrary next URL is accepted. Old /media-upload/ callback fragments move in-browser to the fixed reset page without sending tokens to application endpoints or storing them.

The official SDK still controls emails and recovery. Default emails may point to the production homepage; the self-service address-bar procedure above now uses https://feature-gallery--off-route-presents.netlify.app/reset-password/ before the fragment. No email templates or production pages were changed. Moving forms does not resolve or prove resolution of Netlify authorization errors: observed recovery verification succeeded, but subsequent password-update requests received 401. The reset page explicitly reports unsaved passwords; live completion remains unverified and requires the owner in their own browser. Do not collect their password or recovery link.

## Temporary simplified access (Lou approved)

Anyone admitted by the existing Netlify preview team-login perimeter may use the uploader, without a second website account or uploader role. The function relies only on platform context.user.id (and rejects expired/invalid expiresAt when present), never client headers/cookies or a submitted ID. The fixed site/feature-gallery/build/runtime checks remain on every endpoint. Missing dedicated Notion configuration still disables transfers; this change does not manufacture credentials or activate public anonymous uploads. MEDIA_UPLOAD_IDENTITY_READY is no longer read by intake. The account pages remain available separately but are not linked or called by the uploader. Existing private receipts remain owner-scoped; their owners are now Netlify user IDs. No new invitations, settings, credentials or real uploads were performed.

## Authorized shared publisher credential

Lou approved reusing the existing publisher credential on 2026-12-06. This supersedes earlier instructions requiring a separate credential. Only the verified site’s feature/gallery Branch Deploy defaults to active-media-drafts; other builds do not auto-activate. Every route still checks actual deployment context and the verified Netlify team user before touching Notion. Active intake prefers an explicitly supplied MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN, otherwise uses NOTION_TOKEN at runtime. The isolated test mode never uses that fallback. Existing production function guards remain unchanged. Tests use fake credentials/rows and confirm the shared credential still permits only the fixed Draft creation operations through the restricted client.

If NOTION_TOKEN is production-only, the owner must make the same value available to Functions for feature/gallery in Netlify and redeploy that branch. The connector cannot target an exact named branch when editing environment values; do not broaden to every branch. Live activation/attachment is not proven by fixture tests or a ready deployment.
