# React migration and publishing feedback

## Release boundary

Main serves React and shared authenticated editing together. Production keeps the existing Notion publisher, upload policy and schema. The proposed publication feedback extensions below remain on react-refactor for separate review. Do not apply those schema changes during this release.

The previous live commit is f467ad1d5b6a3003e9a6e169d58f788eba8cee3b. Before future releases record the current successful deploy. Disable edits if needed, preserve new writes and resume the last verified renderer with compatible database tables. A code rollback does not restore data. Preserve content history and images. Reconcile accepted changes before resuming writes.

## Website account transition

The production experience should use one live website. Everyone sees the same published content at the same URLs. Signing in adds account tools according to the verified account’s permissions.

| State | Expected behavior |
| --- | --- |
| Visitor or session still being checked | Render the public page with normal navigation. Omit the entire toolbar, its spacing, edit outlines and account controls, including during first paint. Keep sign-in out of public navigation and the footer. |
| Sign in | Staff go directly to `/sign-in/`. After successful website authentication, open the live homepage with the toolbar. Failed login leaves the user signed out. Recovery and invitation links must finish verification before any privileges appear. |
| Signed in | On regular pages show a floating bottom pill with **Edit**, **Media Upload** linking to `/media-upload/`, and the **account menu** with the signed-in identity and **Log out**. Omit Home, Share, copied editor links and the Visitor selector. Only show authorized actions. |
| Editing | Keep the page in place. Use contextual controls for the field key, permissions, Save, Cancel and Done. Keep unrelated navigation inert. Protect the header and CMS content. **Done** restores browsing with the account toolbar. |
| Log out or session ends | Stay on the current page, including its query and fragment. Exit Edit, remove outlines and toolbar, restore normal interactions and preserve scroll where possible. End privileged activity, clear private state and show public content. On the uploader, stop transfers, clear the queue and require sign-in before further use. |

### Release checks

1. Remove the simulated sign-in, role switching, preview reset, private workspace keys and preview API from the live build. Retire historical editor tokens. Use the website session independently of Netlify team access. Keep the preview protected and separate.
2. Check the session and role on the server for every privileged read, field update, permission change and upload, including chunk and completion endpoints. Deny anonymous, expired and unauthorized requests even with a direct URL or stale client. Keep private responses out of shared caches.
3. Connect the existing uploader to the live service with verified permissions. Keep edits on the shared PostgreSQL content service and preserve saved content through logout. No field save should require a deployment.
4. Invalidate the website session on logout. Notify other tabs and recheck sessions on restore or expiry. Stop polling and pending privileged work. Reject subsequent writes, including retries. If logout fails, report it and allow a retry without claiming success.
5. Verify desktop and touch with a fresh visitor, an editor and an admin. Check direct links, sign-in errors, reloads, account recovery, deep pages, Edit versus Done, upload access, logout in Edit and during upload, browser Back, a second tab, session expiry and direct API denial. Confirm that a new visitor sees published changes with no toolbar.

### Preview limits

The [protected preview sign-in](https://react-refactor--off-route-presents.netlify.app/sign-in/) simulates a session in one tab. Its marker controls UI only. It does not authenticate a website user, revoke existing workspace tokens, or enable real uploads. Preview logout returns to catalog defaults. The saved workspace remains available on the same browser profile after preview sign-in. See [the preview guide](REACT-REFACTOR.md#account-toolbar).

## What the editor sees after a future authorized rollout

Leave **Status** under editorial control. The website writes four separate Notion properties on Artists, Events, Posts and Media. Use the properties together. **Website check** remains a content check. Reporting starts when a notification reaches the publishing service, so an older confirmation can remain visible before delivery.

| Property | Meaning |
| --- | --- |
| Publication Status | Draft when offline, including an archived status. Syncing while preparing a changed publication. Live after a confirmed catalog write or matching existing publication. Issue when an operation fails. |
| Publication Notice | The latest failure, stage, table, record ID, source edit time, safe reason, effect on the site and resolution steps. Cleared on successful reconciliation. |
| Last Published | Time of the last successful catalog publish. Retained on withdrawal or failure. Blank when a historical time is unknown. |
| Published URL | Public detail page or relevant Media destination. Blank on withdrawal or when a hidden photo has no single public destination. |

When a validation check fails, correct the indicated property or page body and save. The last valid record stays online. A failure after the catalog commit can mean the content is already live. Check the URL first. If the notification never arrives, or if Notion is unreachable, a field cannot reliably report that outage. Check delivery history and private function logs by page ID. Retry failed infrastructure deliveries. Trashed pages cannot receive feedback.

## Function inventory

Reviewed against production commit f467ad1 on Dec 18, 2026. The publication feedback changes described here are staged separately on react-refactor.

| Deployed functions | Responsibility and disposition |
| --- | --- |
| publish-content, notion-events | Both use the same publisher. Keep authorization, signed webhooks, validation, conditional catalog writes and reporting. Ignore feedback-only property notifications. Mixed notifications still publish. Never send internal notes in the public feed. |
| media-chunks, media-process-background | Retain authenticated transport and processing. Media import and the CLI initialize both statuses as Draft. Upload failures before page creation stay in the job result because there is no Notion record to annotate. The upload policy permits only Draft. |
| account, media-upload | Serve the legacy account and uploader pages. Retire only after testing the replacement sign-in, callback, logout, reset and upload routes with isolated credentials. |
| site | Replace HTML rendering and sitemap with Next routes after parity tests. Both paths now import catalog-rules.mjs. |
| published-catalog, content-image, share-image | Keep read-only data, original media and social-card endpoints or equivalent routes. Verify existing links and image transformations before removing any URL. |

## Schema and release sequence

1. Run `npm ci` on Node 24 and `npm run test:publisher`. The suite exercises the schema planner, in-memory catalog, simulated Notion writes, signed webhook and restricted draft intake. Run the Next build and local server checks in [the preview guide](REACT-REFACTOR.md).
2. Provision an isolated Notion copy and separate storage for a full staging test. The exported `prepareSchema(client, targets, apply)` accepts a map of test source IDs and an isolated Notion client. Use the test IDs for the publisher too. The command-line wrapper defaults to the configured Off Route sources and a dry run. No build or deployed function runs it.
3. Only for a separately authorized live rollout, review `node scripts/publication-schema.mjs` with the server-side integration. Confirm all four intended tables. Apply with `--apply` outside hosted builds before enabling the changed publisher or uploader. The planner checks all tables before adding missing fields, rejects incompatible existing fields and can be rerun after a partial failure. It never updates page content. Historical rows populate on the next reconciliation. Keep the direct Status automation and signed subscriptions, including page creation for initial draft feedback.
4. Verify successful publish, edit, duplicate delivery, invalid content, repair, withdrawal, banner switching and a media draft. Verify time and links in Notion. Confirm that feedback updates alone cannot republish, and that retrying after failed confirmation keeps the original publication time. Check that real failures are visible in private logs. Never include credentials, headers or raw upstream response payloads in notices.
5. Migrate authentication and persistent page copy separately. Bind roles to the verified website session on each write. Read saved values during server rendering. Confirm two users, lock races, a new visitor, redeploy persistence, storage isolation and a tested restore path. Keep current values only. No editor history or CMS jump links are planned.
6. Verify forms, newsletter receipt, metadata, live-feed availability, image routes, direct links and 404s. Only after an approved cutover, remove duplicate route registrations, legacy HTML helpers in render.mjs and gallery.mjs, obsolete browser scripts and legacy-only build steps. Preserve shared helpers, publisher dependencies and the rollback commit. Do not remove production behavior just because it is excluded from this preview.

## Time and content rules

Use the venue's local time in Notion. Event listings, details, doors, archive rollover and ticket links use the named venue zone when supplied, otherwise the offset in the event timestamp. A fixed offset cannot describe a daylight-saving transition. Date-only entries retain their calendar date and show no invented start time. Denver remains the fallback for records without zone or offset. Posts keep their editorial calendar. The two renderers share artist ordering, banner eligibility and post ordering, and use the same gallery selection logic.
