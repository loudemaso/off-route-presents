# Media uploader — protected feature/gallery branch

`/media-upload/` bulk-imports JPEG, PNG and WebP originals into the existing Notion Media table as Drafts. Editors add credit and Events/Artists/Posts relations in Notion afterward. This branch does not publish records, change schemas, or release the production Gallery UI. Keep Artists/Events/Posts direct Cover Image fields and existing uploads permanently; optional Cover Media relations coexist.

## Access and configuration

Both the existing Netlify team-login perimeter and an active website Identity session are required on the page and every config/start/chunk/status/receipt/cancel/background admission. No additional Identity role is required. Build metadata pins this project and `feature/gallery`; runtime context must confirm a matching Branch Deploy. Production and other branches fail closed.

The browser uses same-origin cookies. After checking platform `context.user`, the server extracts exactly one `nf_jwt` cookie and validates it against the fixed project authority `https://off-route-presents.netlify.app/.netlify/identity/user`, with no redirects/cache and an eight-second timeout. Decoded claims only reject malformed/expired input; authorization requires successful Identity validation and matching user ID. Neither a client-supplied user ID nor Bearer-only request can authorize intake. Service failure fails closed. New ownership keys bind both team and website accounts; legacy team-only sessions cannot be adopted.

Lou authorized reuse of the publisher integration. On this exact branch, absent an explicit override, intake defaults to `active-media-drafts`, preferring `MEDIA_UPLOAD_ACTIVE_NOTION_TOKEN` and otherwise using server-side `NOTION_TOKEN`. Sources are fixed in `ACTIVE_MEDIA_SOURCES`; the browser and destination environment variables cannot redirect writes. Keep credentials in Netlify Functions, never source, browser bundles or logs. `MEDIA_UPLOAD_MODE=disabled` disables intake. Explicit isolated-test mode never falls back to the publisher token.

For a later isolated end-to-end test, set `MEDIA_UPLOAD_MODE=isolated-test`, `MEDIA_UPLOAD_TEST_ENABLED=isolated`, a distinct `MEDIA_UPLOAD_TEST_NOTION_TOKEN`, and `MEDIA_UPLOAD_TEST_SOURCES` JSON with a separate `media` source (optional related-source IDs are validated too). Production IDs, duplicate/invalid IDs and token aliasing are rejected. Tests inject fake Notion and in-memory stores; they do not use live credentials. Do not broaden environment scopes or change global Identity/protection settings as part of a code deploy.

Lou has reported successful live uploads before website-session enforcement. The newer dual-auth hosted path still requires owner verification; a ready deploy and fixture tests alone do not prove authenticated runtime cookie delivery or live Notion attachment. No agent should request the owner's password, recovery token or integration token.

## Attachment and retry contract

The website restriction wrapper permits only request-owned file-upload creation/send/complete and one new Draft page in the fixed Media source. It rejects all queries, existing-record updates/deletes, schema edits, external URL imports, relation/credit properties and publication. Attachment bytes must match the session checksum before page creation. Drafts remain excluded by the publisher and public catalog.

Each intentional selection receives a new server-generated upload session ID and creates a new Draft, including identical files in the same batch or selected later. Import ID is `session:<uuid>`; SHA-256 verifies transport integrity only. Retrying/replaying the same session cannot create another Draft. Uncertain page creation remains locked for owner review. The operator CLI separately retains content-hash dedupe and metadata-conflict checks; it is not the website upload path.

Files are at most 50 MB, within decoded dimension/pixel bounds, and are never resized. Immutable 2 MB chunks go to `/api/media-upload/chunks/:action`; the background processor assembles the original and uses single-part or multipart Notion attachments as required. Notion workspace limits still apply. `/api/media-upload/status` remains an alias for session status, requiring the same dual authorization and ownership. There is no multipart photo/options or hash-lookup website API.

## Queue, cancellation and cleanup

At most two photo tasks and two chunk PUTs run per browser tab. One processing slot remains held through the final status poll, allowing the next photo to transfer during the previous save without unbounded Notion jobs. Uncertain status blocks further processing until reconciled. These are per-tab limits, not an account-wide queue. Retry skips acknowledged chunks and safely resends immutable remaining chunks.

Choose Photos is an accessible native button over a hidden file input. The picker disappears while valid rows exist; Upload/Cancel appear. Local `blob:` thumbnails preserve aspect ratio and make no network request. Their URLs are released on removal, Cancel, Finish, logout and page hide, and recreated for retained rows on return. Completed rows show Uploaded. When every row succeeds, Finish replaces Upload, hides Cancel and clears only local state.

Cancel aborts browser requests/polling/dispatch and clears all rows, with bounded best-effort cleanup. Website logout or an authentication denial likewise aborts and locks the queue until sign-in/reload. Already accepted background saves may finish with their captured verified owner; neither action deletes Notion records. Server cancellation competes atomically with processing and will not delete a claimed processor's chunks. A lost start response may leave a session for later housekeeping.

Temporary stores are `off-route-gallery-upload-temp-v1` and `off-route-gallery-upload-test-temp-v1`; receipts use their separate intake stores. Published production media/catalog storage is untouched. Completed/failed/cancelled chunk bytes are removed; small outcome/lock records remain for retry/review until expiry cleanup.

Config/new-job housekeeping removes eligible chunks in the current dual-account namespace and the same team's retired legacy namespace. Each namespace scans at most 100 rotating manifests per call. Unclaimed transfers idle for 30 minutes are atomically cancelled; chunks renew activity and cleanup rechecks it before deletion. Claimed processors younger than 20 minutes are preserved; older interrupted processors lose bytes but retain review evidence. Sessions expire after 24 hours. Physical deletion occurs on later authorized visits/jobs, not on a guaranteed idle-time schedule. Cleanup failures fail the new start visibly. No production scheduler is added.

## Website accounts

Sign-in and explicit recovery email requests live at `/sign-in/`; `/reset-password/#recovery_token=…` processes a fresh callback and presents the new-password form directly. Missing/expired links lead back to Forgot password. Account pages do not depend on intake configuration, expose uploader navigation, or accept arbitrary return URLs. Successful sign-in returns to the homepage; reopen `/media-upload/` separately.

The official `@netlify/identity` SDK controls account sessions and recovery. Default emails may open the production homepage. The owner can privately preserve the fragment and replace only the address before `#` with `https://feature-gallery--off-route-presents.netlify.app/reset-password/`. If preview protection interrupts, sign in to it first, then reopen the fresh link. Never share tokens or place them in query strings. Recovery email requests can be rate-limited; the page distinguishes 429 from non-Identity access denial. Previously observed password-update 401s are not proven fixed by moving forms; live completion needs owner verification. No email is sent on page load.

The shared account strip starts hidden and displays name/email as text only after website-session validation. Account, banner and uploader modules share one SDK instance. Log out clears the website session and uploader work, not the outer Netlify team session. The SDK clears local state even if remote logout fails; this is not a guarantee of server-wide token revocation. No account-management page is added.

## Usage and verification

Chunks, polling, cleanup and background processing consume applicable Netlify request/compute and temporary Blob usage. Every uploader API request adds one read-only Identity validation and its latency, potentially increasing function execution/credits. Original bytes, normal chunk counts and concurrency limits remain unchanged. Local thumbnails add no Netlify/CDN requests. No new provider, paid plan, credit purchase or production deployment is required by this code; tests do not measure hosted speed or cost.

Run `npm test` for build, actual bundled-client/SDK fixtures, dual-auth rejection, source/policy isolation, chunk integrity, intentional repeated uploads, retry locks, cancellation/cleanup and Draft exclusion. All Notion writes in tests target fake transport. A final owner-run pilot should check sign-in, one upload, logout denial, Draft attachment and unchanged earlier records without publishing test media.
