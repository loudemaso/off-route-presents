# Off Route Presents

Next.js serves the website, sitemap, account pages, editor and Media Upload. GitHub owns the code and assets. Notion supplies published content. Use [dev](https://dev--off-route-presents.netlify.app/) to test changes before releasing [production](https://www.offroutepresents.com/).

## One application

[environments.mjs](environments.mjs) defines the two targets. The Netlify build selects the target by site, context and branch. Browser input cannot choose a workspace, permission or upload destination. Other branch and pull request URLs have no approved write origin or upload target. Each target uses the same React routes, editor, forms, transfer queue and permission checks.

| Behavior | Persistent dev | Production |
| --- | --- | --- |
| Branch | dev | main |
| Access | Netlify team gate, then [website sign-in](https://dev--off-route-presents.netlify.app/sign-in/) | Public site with direct [website sign-in](https://www.offroutepresents.com/sign-in/) |
| Website accounts | Shared Identity directory, real password changes | Same directory |
| Published catalog | Read the public feed | Read the same feed and host the publisher |
| Field values, locks and photos | Persistent dev workspace and image store | Existing live workspace and image store |
| Upload | Private temporary photo draft in dev storage | Draft in the Notion Media table |
| Newsletter | Validate form and store only the latest receipt timestamp | Registered Netlify form |
| Search | No indexing | Public content indexable |

### Iteration and release

1. Use Node 24, npm ci, Python Playwright and Chromium. Run `npm run verify` to check registrations, TypeScript, migration replay, real local database and blob adapters, publisher and upload tests, and both Next builds. The browser suite uses test accounts, a local catalog and isolated delivery fixtures. Use `npm run dev` for local layout work.
2. Push to the persistent dev branch. Verify the commit in Netlify, then test the stable dev URL. Sign in with a website account, save an unlocked field, refresh, upload a sample photo and log out on a detail page. Confirm that staff controls disappear and the page stays put. The Netlify team prompt is separate from website sign-in.
3. Record the last successful production deploy. After release approval and the required checks below, merge the dev pull request into main without squashing or deleting dev. Check the main commit and deployment, forms, published content and sign-in. Fast-forward dev to include the merge after checking for intervening work. A merge promotes code. It never copies dev field edits, locks, test submissions or uploaded drafts.
4. For rollback, preserve accepted writes and field history and restore a compatible known-good deploy. A code rollback leaves data in place. Keep historical SQL migrations and site identifiers intact. Leave older protected deployments behind the team gate until independently retired or reviewed.

### Layout and merge safeguards

Follow [AGENTS.md](AGENTS.md) when adding editable copy or a route. The layout suite checks the Next build manifest, the fixture sitemap and every registered field. It measures the page before and after Edit Mode, focuses visible fields on desktop and touch, and exercises conditional copy through the account menu. Update [the coverage contract](scripts/layout_coverage.py) and test data alongside new features. Run `python -B scripts/test_layout_coverage.py` for the missing-coverage tests and `npm run verify:dev` for the isolated browser checks.

[The main ruleset](.github/rulesets/main.json) records the intended GitHub configuration. Committing a JSON file alone does not activate a rule. In GitHub Settings → Rules → Rulesets, verify an active rule for `main` requires a pull request and an up-to-date `preview` check from GitHub Actions. The [Site checks workflow](.github/workflows/react-preview.yml) runs that job on pushes and pull requests. Preserve stronger existing rules. If the rule is absent, an authorized administrator can import this JSON, check the target and source, activate it and verify the effective branch rules. Keep promotion on hold until enforcement and the candidate's result are verified.

## Website accounts

- Sign in directly at /sign-in/ on www.offroutepresents.com. Use Edit, Media Upload or the account menu. Done exits editing. Log out stays on the same URL and drops editing permissions.
- The server verifies the website account against this site's Identity service. Admin and editor roles come from server-managed app metadata. The permanent dev build uses the confirmed owner address in the server-side role configuration. Production uses the confirmed address configured by OFF_ROUTE_FIELD_ADMIN_EMAIL. Other branches and PRs do not inherit the dev owner assignment. The confirmed owner has admin access and the confirmed Off Route founder address has editor access. Media Upload requires either of these permissions or an explicit uploader role. Self-registration alone grants no management rights. OFF_ROUTE_DISABLE_EDITS=1 disables edits on the next production deployment and keeps public reads working.
- Shared site copy and locks use Netlify PostgreSQL. The legacy site identifier is retained to preserve registered field keys. Public values are loaded per request. Production uses one dedicated workspace and the off-route-public-fields-v1 image store. Only current public images can be retrieved. Changes to individual fields require no code deploy.

## Published content

- `published-content` in the production Netlify Blobs store is the published CMS dataset. It contains current records and revision-bearing unpublish markers. There is no build seed or per-record override layer.
- `/publish` validates one changed Notion record, copies its images to persistent storage, and atomically updates the dataset. Conditional writes retry concurrent changes; older revisions cannot replace newer ones.
- The React server reads the published catalog through the existing versioned endpoint and selects records by page.
- Each warm server refreshes the CMS snapshot on demand after 30 seconds. A brief upstream outage allows up to two minutes of additional fallback.
- CMS images use content-addressed `/content-images/` originals. Netlify Image CDN supplies responsive WebP derivatives, with lazy loading below the fold. Brand originals stay in `Resources/Brand/` unchanged.

Only main packages the publisher, webhook listener, catalog, content-image and social-card functions. Both targets package the authenticated upload handlers. Both use the published catalog endpoint without passing cookies or account tokens. The feed excludes private records, credentials and publishing diagnostics. This separation relies on deployment policy within one Netlify project. Keep untrusted code away from project credentials.

## Editing and publishing

The editor-facing instructions are in the [Publishing Guide](https://www.notion.so/41d27987112881249b59c922918684a7).

Each Artists, Events, and Posts table has a **Status is edited → Send webhook** automation to `https://off-route-presents.netlify.app/publish`, with the `x-publish-secret` header. Include Status in the payload. Keep this explicit publish/unpublish path alongside the signed page-edit subscription.

1. Create a Draft with Name. All other content fields are optional. A blank Slug is generated from Name and saved back to Notion, with a numeric suffix for duplicate names within the same table. Existing slugs stay stable on rename. Blank post Publish Dates are set on first publication using the Denver calendar date and saved to Notion; subsequent publication preserves them, as well as any date you entered yourself. A Notion page cover remains the fallback for Cover Image. With neither image, cards and details use a layout without an image. Events without Show Starts appear after dated upcoming events and display no date or show time.
2. Check **Website check**, then set Status to Published. The webhook runs asynchronously; check the website after it completes.
3. Once the integration webhook is activated, edit Published records directly: property and body changes automatically update the site. Use Draft while composing changes you do not want visible; Draft temporarily removes the page.
4. Set Draft or Archived before moving a record to Trash. There is no scheduled deletion scan.

Changing a Slug changes the URL; the old URL has no redirect. Keep live slugs stable. Website check validates Name and the format of an optional supplied Slug, not delivery or slug uniqueness. The Notion integration needs Update content capability for generated properties. Default values are reserved atomically in the catalog before writing them to Notion, so retries and concurrent equal names are safe; failed writeback leaves public content unchanged. Reservations persist when records are unpublished. Generated property writes never change Status; duplicate content is skipped.

Supported body blocks: paragraphs, headings, lists, quotes, dividers, and images. Image formats: WebP, JPEG, PNG, GIF, and AVIF. Published images are copied, so the site does not depend on expiring Notion file links.

Invalid content preserves the last valid publication, returns `published: false`, logs `publication_rejected`, and saves a report at `publishing-errors/<page-id>`. Fix the indicated issue and change Status again. Infrastructure failures remain errors; if Notion pauses an automation, resolve the failure and resume it in that table.

Keep NOTION_TOKEN and PUBLISH_SECRET in server settings. Live publishing requires the authenticated production endpoint. The proposed publication feedback schema remains deferred. See [MIGRATION.md](MIGRATION.md).

## Signed automatic edit subscription

Activate a Notion integration subscription for `page.properties_updated`, `page.content_updated`, `page.deleted`, and `page.undeleted`. Its destination is `/notion-events/<NOTION_WEBHOOK_SETUP_SECRET>` on the production site. Set the randomly generated setup secret in Netlify's production environment first. The URL protects the initial one-time verification exchange; subsequent events also require a valid raw-body HMAC-SHA256 signature using Notion's verification token. The token is stored privately in Blobs with a create-only write. Retrieve it during setup using GET to the endpoint with `x-setup-secret`; retrieval closes permanently after the first signed event. Never put either secret in Git.

The handler fetches current page state, limits publication to the configured content tables, and reuses `/publish` validation and conditional writes. It fingerprints properties and recursive body content before processing images, normalizing expiring Notion file URLs. Unchanged Notion uploads reuse stored media. Notion aggregates body events and later property edits over roughly a minute. No polling schedule, artificial sleep, production deploy, or AI call runs per edit. Transient failures return errors so Notion can retry; validation failures retain the last valid content and record a publishing error.

## Gallery and Media Upload

The production site includes a `/gallery/` page, explicit Events/Artists/Posts associations, an uncropped collage of all related eligible media after existing related sections, click-to-open media, numeric Display Order, and YouTube/Vimeo embed handling. A supported YouTube/Vimeo Content Source URL selects video mode, with Upload as its optional poster. Otherwise Upload is the primary photo, followed by a validated direct-image URL.

The website uploader accepts JPEG, PNG and WebP originals up to 50 MB. Every upload requires a verified website session and an authorized account. Both deployments transfer immutable chunks and check ownership, size, integrity and decoded image data. The live processor creates one Notion Draft per upload session. Retrying a session reuses its receipt. A deliberate new selection can create another Draft. Review uncertain results before retrying.

The dev processor keeps the verified chunks as a private draft. Access expires after 24 hours. Physical cleanup runs on subsequent authorized visits or transfers by the owner. The dev destination ignores inherited live Notion credentials. Use a disposable photo for testing. End-to-end publication requires separate authorization and an isolated Notion setup.

For batch import, run `node scripts/import-gallery.mjs FOLDER CONFIG.json` with NOTION_TOKEN and NOTION_GALLERY_SOURCE. The JSON contains `credit` and optional `events`, `artists`, `posts` arrays of page IDs. The importer creates one Draft per image and skips content hashes already imported. Run a single importer at a time. Each file must be at most 20 MB and within the workspace upload allowance. Review titles and relations before bulk publishing.

## Connected Gallery content source

The [Gallery table](https://www.notion.so/42d2798711288151bc6be56f54e02663) lives under Off Route Presents. Its source ID is `42d27987-1128-8191-877a-000bee6a2fef`, registered alongside Artists, Events and Posts in `notion.mjs`. `NOTION_GALLERY_SOURCE` can override it, but no new environment variable is required. This identifier is not a credential. The table inherits the existing Off Route Presents Website and Netlify connections. The existing signed Notion page-edit subscription sends property/body changes to the same production publisher, which now recognizes Gallery.

Create one Draft per photo/video, add Upload or a Content Source URL, then link Events, Artists and Posts as needed. For a supported YouTube/Vimeo source, Upload supplies the optional poster; otherwise Upload is the photo. Name supplies image alt text and no captions appear below collage tiles. Optional Credit appears in the lightbox. Display Order sorts ascending, then Notion creation time newest first. Hide from Gallery affects only the main archive, and is independent of Homepage Banner. Check Homepage Banner on one published photo to switch the homepage after sync. The publisher unchecks the previous published selection. With no selected photo, the bundled image remains. All published photos, including former Cover only records, are eligible for galleries. Existing stored records gain changed fields on their next publication; deployment does not republish content. Media does not use separate Cover Image, Image Alt or Caption properties. Artists/Events/Posts retain their direct Cover Image properties permanently. Review Website check, then change Status to Published; use Draft or Archived to remove it. Published Gallery records are included in the shared public catalog on both targets. The Gallery publisher requires media as well as Name.
