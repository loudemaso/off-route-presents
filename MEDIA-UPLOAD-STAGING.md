<!-- Current uploader access: BOTH Netlify team protection and a verified website Identity session. -->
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

The chunk uploader does not query existing Media records. It creates request-owned single-part or multipart image attachments and creates a new page in the exact Media source with `Status=Draft`. A create must use that request's validated uploaded bytes/hash. It sends no Credit, Events, Artists or Posts properties; editors manage these in Notion. Existing-page updates/deletes, schema edits, arbitrary source queries, external URL imports and Published status are rejected. The uploader cannot publish or edit an existing record. Every separately selected upload creates a new Draft, even with identical bytes/name. Previously created records remain unchanged. The shared CLI retains its existing content-deduplication and metadata/conflict checks.

The publisher on main at `6e1e629a0fe1cd5dc2789372269d5751b998a6c8` checks for Published before preparing/loading media or generating defaults. A new Draft produces no public item. Fake integration tests drive an active-ID Draft through the current publisher and public catalog and verify no media loading, default writes or gallery exposure. No real active-table write was used to prove this. Notion may maintain its normal reciprocal relation backlinks; the uploader sends no PATCH to existing pages.

## Owner activation — not performed

1. Keep existing Netlify team protection. The uploader requires both the verified Netlify team session and an active website Identity session; no additional Identity role is required. Do not loosen protection, change global Identity settings or upgrade a plan as part of this change.
2. Use the existing publisher integration, as Lou authorized. It must already have access to Media and its related sources plus permission to attach files and create pages. Do not change its permissions silently.
3. Ensure the existing NOTION_TOKEN is available to Functions for the exact feature/gallery branch, preserving its production value and scopes. No MEDIA_UPLOAD_MODE is required for this specific trusted branch unless explicitly overriding the default. Never paste the token into chat or Git.
4. Owner verification of credential/configuration availability remains pending. The connector's environment-variable read returns secret-bearing values rather than a metadata-only list and was blocked by approval review. Its write schema has a generic `branch` context but no explicit branch-name parameter, so it is not used to configure this branch. Use the supported dashboard UI for an exact branch value. No existing narrow credential or credential permissions were assumed verified.
5. Lou needs the existing Netlify team login and his website Identity sign-in. No additional role or MEDIA_UPLOAD_IDENTITY_READY setting is required. Existing Identity accounts and settings are left unchanged.
6. Redeploy feature/gallery, then perform a separately approved small real pilot: one synthetic photo, exact duplicate, a duplicate after editing its metadata in Notion, invalid/>50 MB file, and transient failure. Check actual Upload attachment, Draft status, one item per intentional upload session, unchanged earlier records and no publication. Do not automatically publish test uploads. This is the remaining live-write verification step, not completed by a ready build.

## Identity password recovery before intake activation

The account forms work even while the uploader connection is missing and file controls are disabled. On `/sign-in/`, Lou can expand **Forgot password?**, enter his own Identity account email and submit **Send reset email**. Only that user action calls the official `@netlify/identity` requestPasswordRecovery method; no email is sent on page load. Default templates use the configured project's ConfirmationURL and token fragment. Lou's dashboard-generated email was observed to land on the public homepage, which has no callback form; this change does not touch that homepage.

The installed supported SDK (2.0.1) exposes requestPasswordRecovery(email) with **no redirect argument**. A custom branch redirect cannot be promised from that method. No undocumented redirect_to API, custom email template, global SiteURL change or paid upgrade was added. The exact allowlisted account callback is:

`https://feature-gallery--off-route-presents.netlify.app/reset-password/`

If a fresh email opens the production homepage, **Lou alone** can keep its recovery fragment in his own address bar, replace only the URL before `#` with the fixed callback above, and press Enter. Do not give the link/token to an agent or put it in a query string. If team protection interrupts the visit, complete that sign-in first, then reopen the fresh email and repeat locally. If expired, request a fresh email; Netlify limits recovery mail to one per user per 15 minutes.

On the allowlisted page, handleAuthCallback runs before any intake readiness check. A recovery callback displays **Choose a new password** with password and confirmation fields, even with no uploader token or role. Lou enters/submits it himself; updateUser receives only the password, never roles or app metadata. The SDK clears the hash as part of callback handling. No application storage/log persists a link or token. Invalid/expired callbacks remain closed; finishing recovery never enables uploads by itself. Mock callbacks test this without any real user link, password or outgoing email.

Sources: [Netlify email defaults and limits](https://docs.netlify.com/manage/security/secure-access-to-sites/identity/identity-generated-emails/), [supported SDK recovery](https://www.npmjs.com/package/@netlify/identity), [Notion capabilities](https://developers.notion.com/reference/capabilities), [Notion direct uploads](https://developers.notion.com/guides/data-apis/uploading-small-files).

## Upload and receipt behavior

No public navigation link points to `/media-upload/`. The site-themed form has an accessible multiple-file picker/drop area, per-photo progress and retry with a bounded two-photo pipeline. There are no tag or credit controls, and the page does not query related sources. Every chunk/upload/status endpoint requires both Netlify’s verified context.user and a freshly server-verified website Identity session, rejecting missing or expired sessions. No website Identity role is required. Client claims, user-editable metadata, hostname and hidden links do not authorize access. Write requests must be same-origin. Private responses are no-store/noindex.

Photos are never silently resized. Website photos accept decoded still JPEG/PNG/WebP bytes up to **50,000,000 bytes (50 MB)**, 40 megapixels and 12,000 pixels per side. Each browser transfer is at most 2,000,000 bytes. Browser file selection alone does not copy bytes into server storage. Files above 20 MiB use Notion multipart uploads after server validation. No conversion or resizing is performed. `media-import.mjs` is shared with the CLI importer, which keeps its 20 MiB local-file allowance and still GIF/AVIF support. CLI jobs must not overlap each other or website intake on the same destination.

Active-mode receipts use private `off-route-media-intake-active-drafts-v1`; isolated-mode receipts use `off-route-media-intake-test-v1`. Neither is the published catalog store. Website receipts use source/session keys and contain the integrity checksum, hashed account ID, phase and timestamp; no image bytes, token or email. Conditional claims prevent extra creates from retries of the same session, and status is owner-scoped. Failures before page creation can be retried. An ambiguous create retains a session reconciliation lock rather than blindly retrying. The website does not search Notion by content; a new explicit upload session is an intentional new Draft. Reconcile uncertain receipts before clearing anything. Remove resolved test receipts after the pilot (target within 30 days); no automatic deletion job was added.

## Deployment boundary and isolated tests

The build bundles non-secret branch/context/site/deploy/commit metadata into Functions because BRANCH and CONTEXT are not runtime variables. Both page/API require the exact project's feature/gallery Branch Deploy artifact and runtime branch-deploy context; contradictory deploy/site IDs are denied. Stable and immutable URLs route to their own artifacts; authenticated page responses carry X-Intake-Commit. Missing activation configuration shows a disabled setup shell. Other branches, production and unknown context return 404. A ready build does not replace authenticated HTTP verification.

Optional `MEDIA_UPLOAD_MODE=isolated-test` retains the prior test-only mode with `MEDIA_UPLOAD_TEST_ENABLED=isolated`, `MEDIA_UPLOAD_TEST_NOTION_TOKEN`, and `MEDIA_UPLOAD_TEST_SOURCES` JSON. Those sources must be distinct from all known active IDs, and the test credential must be separate. Automated tests inject fake Identity, Notion and stores; no duplicate live table or live credential is required for them. Active mode never falls back to isolated mode on invalid configuration.

Artists, Events and Posts keep direct Cover Image fields/uploads permanently. Optional Cover Media coexists; neither deployment nor intake renames, clears or removes them.

## Dedicated account pages

Sign-in and recovery email requests live at /sign-in/; direct recovery callbacks and password completion live at /reset-password/ on the stable protected feature-gallery branch. Neither page depends on intake configuration or an uploader role. Both retain the strict build/runtime branch guard and outer Netlify protection. Successful login and non-recovery authenticated callbacks return only to the homepage; no arbitrary next URL is accepted. Neither account page links to the uploader. Old /media-upload/ callback fragments move in-browser to the fixed reset page without sending tokens to application endpoints or storing them.

The official SDK still controls emails and recovery. Default emails may point to the production homepage; the self-service address-bar procedure above now uses https://feature-gallery--off-route-presents.netlify.app/reset-password/ before the fragment. No email templates or production pages were changed. Moving forms does not resolve or prove resolution of Netlify authorization errors: observed recovery verification succeeded, but subsequent password-update requests received 401. The reset page explicitly reports unsaved passwords; live completion remains unverified and requires the owner in their own browser. Do not collect their password or recovery link.

## Temporary simplified access (Lou approved)

Anyone admitted by the existing Netlify preview team-login perimeter may use the uploader, without a second website account or uploader role. The function relies only on platform context.user.id (and rejects expired/invalid expiresAt when present), never client headers/cookies or a submitted ID. The fixed site/feature-gallery/build/runtime checks remain on every endpoint. Missing dedicated Notion configuration still disables transfers; this change does not manufacture credentials or activate public anonymous uploads. MEDIA_UPLOAD_IDENTITY_READY is no longer read by intake. The account pages remain available separately but are not linked or called by the uploader. Existing private receipts remain owner-scoped; their owners are now Netlify user IDs. No new invitations, settings, credentials or real uploads were performed.

## Authorized shared publisher credential

Lou approved reusing the existing publisher credential on 2026-12-06. This supersedes earlier instructions requiring a separate credential. Only the verified site’s feature/gallery Branch Deploy defaults to active-media-drafts; other builds do not auto-activate. Every route still checks actual deployment context and the verified Netlify team user before touching Notion. Active intake prefers an explicitly supplied MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN, otherwise uses NOTION_TOKEN at runtime. The isolated test mode never uses that fallback. Existing production function guards remain unchanged. Tests use fake credentials/rows and confirm the shared credential still permits only the fixed Draft creation operations through the restricted client.

If NOTION_TOKEN is production-only, the owner must make the same value available to Functions for feature/gallery in Netlify and redeploy that branch. The connector cannot target an exact named branch when editing environment values; do not broaden to every branch. Live activation/attachment is not proven by fixture tests or a ready deployment.


## Temporary chunk transport (feature/gallery only)

The browser sends immutable 2 MB chunks to `/api/media-upload/chunks/`. Session IDs are generated server-side, tied to the verified Netlify user, and expire after 24 hours. Size, chunk count/length, original SHA-256, decoded format/dimensions, branch/site, same-origin mutations and ownership are checked server-side. The background endpoint receives only a session ID, never a large request body or a credential. It assembles the original, uses the shared importer and session receipt, attaches bytes to Notion and creates one Draft. The old website photo/options routes are no longer exposed. `/chunks/receipt?id=…` provides owner-scoped session reconciliation; the legacy status URL now also expects a session ID, not a content hash.

Temporary stores are `off-route-gallery-upload-temp-v1` (active Draft intake) and `off-route-gallery-upload-test-temp-v1` (isolated test mode). Neither is the production published catalog/media store. Chunk bytes are deleted after processing (success or reported failure), and on cancellation before processing. Small session/result/lock records remain until expiry cleanup. Abandoned sessions become inaccessible after 24 hours; physical deletion occurs on a later authenticated uploader visit/config request or new job, with at most 100 rotating manifest checks per call and deletion restricted to the current user. **There is no guaranteed deletion at the 24-hour mark when the uploader is idle.** Branch deployments do not run scheduled functions; no production scheduler or account setting is added. A processing timeout stays locked for review; its bytes become eligible for cleanup after 20 minutes, beyond the function runtime limit.

Keep the tab open until the batch completes. Within the tab, Retry resends immutable chunks safely or checks an already-started job; refresh loses the in-browser file queue. Selecting a previously imported photo again creates another Draft; its earlier record is not read or changed. Notion workspace upload limits still apply (e.g. Free workspace limits can reject a valid 50 MB website selection).

Usage: each chunk, status poll, cleanup and background processor consumes applicable Netlify requests/compute; temporary Blob operations also use the project's existing service. No new provider, permanent image copy, plan upgrade, credit recharge, production deploy or settings change is introduced. Cost is not measured by the tests. Originals live in Notion after completion. Browser fixtures use fake Notion transport only; a successful protected deploy is not proof of a live Notion write.

## Bounded upload concurrency

The website runs at most two photo tasks and two chunk PUT requests globally per tab. One Notion processing slot is held through the final status poll, so the next photo can transfer during the previous save without initiating parallel Notion jobs. An uncertain processing response or polling failure blocks new processing jobs in that tab until that session or receipt is confirmed; it does not free a slot for unlimited background work. This is a browser scheduling limit, not an account-wide quota; server authentication, immutable chunks and conditional receipt claims remain authoritative across tabs. All started transfers settle before Retry is enabled. A retry in the same session skips acknowledged chunks and resends only unacknowledged chunks; a new/expired session resets that acknowledgement set. Individual removal remains disabled while the batch is active; completed rows show Uploaded instead of Remove. The adjacent Cancel button remains usable during the batch. Closing/reloading the tab does not cancel an already-started server job; existing expiry/reconciliation rules still apply.

Concurrency preserves original bytes and normal chunk counts. It may shorten network waits, but cannot exceed the user's available uplink. Total compute can vary, and no hosted speed or credit saving is claimed without measurements. Polling remains every two seconds for only the single processing slot; there is no new service or plan setting.

## Simplified page and cancellation

The uploader has no introductory green hero banner and is titled Media Upload. Choose Photos is a native keyboard-accessible button that invokes the hidden multiple-file input; Upload starts the queue. No tag/credit controls or publishing guidance are shown.

Cancel aborts active browser fetches, stops queued dispatch and polling, and clears every selected row. A new batch can be selected immediately; run-specific abort guards prevent late callbacks from changing its queue. Best-effort cleanup of known unfinished sessions is bounded to two requests. An upload whose start response was lost may leave a temporary manifest until the normal expiry sweep. Cancel never deletes Notion records. Already-saved Drafts remain, and a background save already dispatched may still finish. Cancel itself shows no informational message. Before another job is dispatched in the same tab, any known earlier save is checked to completion.

Server cancellation atomically competes for the same claim as background processing. A claimed save returns a conflict and retains its chunks. A cancelled session keeps a small tombstone until expiry, rejects further work, and deletes any chunk that finished writing after cancellation. Cancelling a completed session preserves its outcome and its Notion Draft.

## Local photo previews

Selected supported photos have small local `blob:` thumbnails beside their filenames. The browser preserves original bytes and uses `object-fit: contain`, lazy loading and asynchronous decoding. Creating previews makes no network/CDN request and does not add Netlify usage. URLs are revoked when a photo is removed, the queue is cancelled or the page is hidden, and recreated for retained rows when returning to the page. Retrying retains the same preview; finished rows keep it until the queue is cleared. Invalid formats/oversize selections do not allocate previews. Cancel reuses the existing ink-outline secondary-control treatment.

## Intentional repeated uploads and new-job cleanup

Every website selection has a server-generated upload session ID. Same-name or identical files selected twice, including in one batch, produce two Drafts. The existing Import ID property stores `session:<uuid>` for new website imports; no schema change or old-row migration is needed. SHA-256 remains only for transport integrity and validating the exact attached bytes. It does not block intentional repeat uploads. Retrying/replaying the same session cannot create another Draft. The CLI retains its older content-based behavior.

Each valid new job first runs owner-scoped housekeeping. It removes leftover chunks from terminal results; unclaimed transfers idle for 30 minutes are atomically cancelled and cleared. Each chunk renews its activity lease, and cleanup rechecks activity after claiming so another active tab is preserved. Claimed processors younger than 20 minutes are untouched; older interrupted processors lose only their bytes and retain their review lock/result evidence. Expired session records are removed after 24 hours. Metadata scans rotate in batches of 100, so a large backlog may require multiple starts/visits. A storage cleanup failure fails the start visibly and is retried on a later start. No background idle-time deletion schedule or production settings are added.

### Shared website account banner

All shared layouts include a hidden account strip above the main header content. The browser reveals it only after the website Identity SDK reports a user and a same-origin, no-store Identity `/user` check confirms that session. Name/email stays in browser text nodes, never the rendered public catalog or cached HTML. Page entry, focus and cross-tab session changes refresh the display. Account and banner modules share one bundled SDK instance.

Log out uses the website Identity SDK and hides the strip after its local session is cleared. The SDK clears that local session even if remote logout fails; this is not a guarantee of server-wide revocation. Netlify team preview protection and its uploader authorization are separate and unchanged. No account management page or additional navigation link is added.


### Website sign-in required for upload

The uploader page and every config/start/chunk/status/receipt/cancel/background admission require both accounts. The browser sends normal same-origin cookies, not a new Bearer header. Server verification extracts exactly one `nf_jwt` cookie and calls only `https://off-route-presents.netlify.app/.netlify/identity/user` with no redirects, no cache and an eight-second timeout. This is the existing project's Identity authority, not a production content API or a bypass of the preview gate. Token decoding rejects malformed/expired input only; authorization requires successful Identity validation and matching user ID. Service failure fails closed. No Notion credential is exposed.

New ownership keys bind the team account and website account. Legacy team-only sessions cannot be resumed/adopted. Authenticated config/start sweeps also retire eligible terminal/expired/stale chunks in that same team user's legacy namespace, while preserving active sessions/claimed processors; each namespace has the existing 100-manifest rotating bound. No other team's namespace is swept.

Website logout immediately aborts browser work, releases local previews and blocks further dispatch. Authentication denial also locks the client. Background work already accepted after server verification can finish using its captured owner; logging out never deletes Notion Drafts. Sign in, then reopen `/media-upload/`; account pages retain no uploader link or return redirect.

Each uploader API request now adds one read-only Identity verification call and its latency; status polling and chunk requests consequently increase Identity traffic and may increase function execution duration/compute credits. Original byte transfer volume, storage limits and upload concurrency are unchanged. No paid plan or billing setting changes. Hosted success with a real website session must be verified by the owner; fixture tests do not prove runtime cookie delivery or Identity service availability.
