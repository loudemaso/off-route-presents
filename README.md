# Off Route Presents

Notion edits content. GitHub owns code and brand assets. One Netlify project serves the website and receives authenticated publishing webhooks.

## React site and editing

The Next.js App Router serves the public site, newsletter receipt, sitemap, account pages and Media Upload. Production runs on main. The [preview guide](REACT-REFACTOR.md) describes the separate protected lab. The [migration notes](MIGRATION.md) record the cutover and follow-up work.

- Sign in directly at /sign-in/ on www.offroutepresents.com. Use Edit, Media Upload or the account menu. Done exits editing. Log out stays on the same URL and drops editing permissions.
- The server verifies the website account against this site's Identity service. Admin and editor roles come from server-managed app metadata. A confirmed account matching the server setting OFF_ROUTE_FIELD_ADMIN_EMAIL has admin access and the confirmed Off Route founder address has editor access. Media Upload requires either of these permissions or an explicit uploader role. Self-registration alone grants no management rights. OFF_ROUTE_DISABLE_EDITS=1 disables edits on the next production deployment and keeps public reads working.
- Shared site copy and locks use Netlify PostgreSQL. The legacy site identifier is retained to preserve registered field keys. Public values are loaded per request. Production uses one dedicated workspace and the off-route-public-fields-v1 image store. Browser workspaces stay separate. Only current public images can be retrieved. Changes to individual fields require no code deploy.

## Permanent dev branch

Open [dev sign-in](https://dev--off-route-presents.netlify.app/sign-in/) after the Netlify team access check. Use your regular website account. This branch uses the same sign-in page, Identity service, role checks, toolbar and logout as production. Password recovery affects the shared account and may return to the primary site. Each hostname has its own browser session.

Dev reads the published Notion catalog. Its page edits, locks and field photos stay in a separate shared dev workspace. A code merge does not publish these edits. Newsletter submissions and Notion media transfers stay disabled. Other previews retain the demo workflow.

## Production architecture

- `published-content` in the production Netlify Blobs store is the published CMS dataset. It contains current records and revision-bearing unpublish markers. There is no build seed or per-record override layer.
- `/publish` validates one changed Notion record, copies its images to persistent storage, and atomically updates the dataset. Conditional writes retry concurrent changes; older revisions cannot replace newer ones.
- The React server reads the published catalog through the existing versioned endpoint and selects records by page.
- Each warm server refreshes the CMS snapshot on demand after 30 seconds. A brief upstream outage allows up to two minutes of additional fallback.
- CMS images use content-addressed `/content-images/` originals. Netlify Image CDN supplies responsive WebP derivatives, with lazy loading below the fold. Brand originals stay in `Resources/Brand/` unchanged.
- The build copies seven selected handlers from `netlify/functions` into `netlify/runtime`. Legacy HTML handlers are excluded. Each bundle contains only its imported code and dependencies. Build output contains only the design assets the site uses.

Artists, Events and Posts keep their direct `Cover Image` fields and existing uploads permanently. The publisher uses the direct upload, then the Notion page cover. [Banner and migration notes](COVER-MEDIA-STAGING.md).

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

## Code changes and development

Use Node 24, npm ci, Python Playwright and Chromium. Run npm run verify:preview and npm run verify:release. The latter tests the permanent dev build and the production build using an isolated local database, a test Identity authority and fixture content. No tests send newsletter submissions or write to Notion. Review on dev, then use a merge commit into main and keep dev. Confirm the production deploy, seven migrations on initial rollout, the registered form, the published catalog and sign-in.

`NOTION_TOKEN` is used server-side by the publisher and, as authorized, the signed-in production/branch Draft uploader. `PUBLISH_SECRET` authenticates `/publish`. Keep both in Netlify, never in source or browser code. The production website must remain public for Notion webhook delivery; the publisher itself requires its secret.

Content updates do not trigger builds. Requests, function execution, image transformations, bandwidth, and storage still consume hosting resources. HTML caching remains off; immutable content images remain cached.

The old GitHub Pages HTML, demo data, build staging, and migration code have been retired. There are no old-address redirects. Git history retains earlier versions. Public pages permit indexing. Placeholder social links and sample badges/ticket overrides have been removed.


## Signed automatic edit subscription

Activate a Notion integration subscription for `page.properties_updated`, `page.content_updated`, `page.deleted`, and `page.undeleted`. Its destination is `/notion-events/<NOTION_WEBHOOK_SETUP_SECRET>` on the production site. Set the randomly generated setup secret in Netlify's production environment first. The URL protects the initial one-time verification exchange; subsequent events also require a valid raw-body HMAC-SHA256 signature using Notion's verification token. The token is stored privately in Blobs with a create-only write. Retrieve it during setup using GET to the endpoint with `x-setup-secret`; retrieval closes permanently after the first signed event. Never put either secret in Git.

The handler fetches current page state, limits publication to the three content tables, and reuses `/publish` validation and conditional writes. It fingerprints properties and recursive body content before processing images, normalizing expiring Notion file URLs. Unchanged Notion uploads reuse stored media. Notion aggregates body events and later property edits over roughly a minute. No polling schedule, artificial sleep, production deploy, or AI call runs per edit. Transient failures return errors so Notion can retry; validation failures retain the last valid content and record a publishing error.

Image bounds: post cards 340px desktop / 300px mobile; artist cards 420px; event cards 440px; event detail posters at most 700px / 75vh; article images 600px / 70vh on mobile. Posters and article images use contain to preserve the full artwork; card photos use cover.

## Gallery and private website tools

The production site includes a `/gallery/` page, explicit Events/Artists/Posts associations, an uncropped collage of all related eligible media after existing related sections, click-to-open media, numeric Display Order, and YouTube/Vimeo embed handling. A supported YouTube/Vimeo Content Source URL selects video mode, with Upload as its optional poster. Otherwise Upload is the primary photo, followed by a validated direct-image URL.

Deploy Previews and Branch Deploys use the live shared published catalog, including production media URLs. Public content rendering does not read Notion, copy content at build time, or fall back to sample data. The separately protected uploader creates Drafts in Media; it does not supply public rendering data. Published Notion edits flow through the existing production webhook and appear on catalog refresh without a code deploy. Drafts stay hidden. Runtime publishing and webhook entry points reject nonproduction requests before any Notion or storage access, even with a matching secret. Keep the existing Netlify project's **Deploy all branches** setting, as Lou prefers; preserve `main` as production and team sign-in for nonproduction. Production code releases deploy from `main`; existing preview branches and settings are retained. Branch deploys exclude the live functions.

`/api/published-content` is a versioned GET/HEAD endpoint served only in production. It exports allowlisted rendered content fields, never the raw publication snapshot, reservations, fingerprints, webhook tokens or error reports. Previews fetch it server-side without forwarding cookies or credentials. Shared image derivatives and inline body images use the production image CDN, while page links stay within the preview. An unavailable or incompatible catalog returns a content error rather than showing stale examples. Gallery shows Published records from the connected Gallery table.

The read API narrows the application's interface; it is not a platform permission boundary against arbitrary code in the same Netlify project. Netlify injects same-project Blobs access into functions. Stronger isolation would require moving publishing/storage to a separate project with no storage credentials in frontend deployments. No such migration is part of this change.

For a later isolated Notion end-to-end test, prepare separate test data sources for Gallery and its related Events/Artists/Posts, a test-only integration and secrets, and isolated storage. Publishing/webhook entry points reject nonproduction writes; an explicit reviewed isolated publisher configuration is needed before testing publication. The Draft-only uploader already has a separate isolated-test mode documented in MEDIA-UPLOAD-STAGING.md. Do not point an isolated publishing test at production tables, credentials, webhooks or storage; the separately authorized active-Media Draft uploader is a distinct restricted path.

The Gallery data source is connected to the existing production publisher. The Gallery interface and compatible publisher were released together. New items default to Draft; only Published media is exported to the shared catalog.

For batch import, run `node scripts/import-gallery.mjs FOLDER CONFIG.json` with NOTION_TOKEN and NOTION_GALLERY_SOURCE. The JSON contains `credit` and optional `events`, `artists`, `posts` arrays of page IDs. The importer creates one Draft per image and skips content hashes already imported. Run a single importer at a time. Each file must be at most 20 MB and within the workspace upload allowance. Review titles and relations before bulk publishing. The website bulk uploader is separate and requires website sign-in on production (plus team sign-in on the existing protected branch): it accepts up to 50 MB JPEG/PNG/WebP files and intentionally allows repeat selections. See [uploader access, operation and verification](MEDIA-UPLOAD-STAGING.md).

## Connected Gallery content source

The [Gallery table](https://www.notion.so/42d2798711288151bc6be56f54e02663) lives under Off Route Presents. Its source ID is `42d27987-1128-8191-877a-000bee6a2fef`, registered alongside Artists, Events and Posts in `notion.mjs`. `NOTION_GALLERY_SOURCE` can override it, but no new environment variable is required. This identifier is not a credential. The table inherits the existing Off Route Presents Website and Netlify connections. The existing signed Notion page-edit subscription sends property/body changes to the same production publisher, which now recognizes Gallery.

Create one Draft per photo/video, add Upload or a Content Source URL, then link Events, Artists and Posts as needed. For a supported YouTube/Vimeo source, Upload supplies the optional poster; otherwise Upload is the photo. Name supplies image alt text and no captions appear below collage tiles. Optional Credit appears in the lightbox. Display Order sorts ascending, then Notion creation time newest first. Hide from Gallery affects only the main archive, and is independent of Homepage Banner. Check Homepage Banner on one published photo to switch the homepage after sync. The publisher unchecks the previous published selection. With no selected photo, the bundled image remains. All published photos, including former Cover only records, are eligible for galleries. Existing stored records gain changed fields on their next publication; deployment does not republish content. Media does not use separate Cover Image, Image Alt or Caption properties. Artists/Events/Posts retain their direct Cover Image properties permanently. Review Website check, then change Status to Published; use Draft or Archived to remove it. Published Gallery records are included in the shared public catalog and the protected Gallery branch; the production Gallery interface is released. The Gallery publisher requires media as well as Name. No example media was published during setup.

Production account pages are `/sign-in/` and `/reset-password/`. Default Identity email callbacks landing on the homepage route to the correct account form using their fragment, without email-template changes. `/media-upload/` checks website Identity on the server for both its page and every upload API; the production site does not require Netlify team sign-in. No upload navigation is added publicly. Live sign-in/reset/upload verification requires the owner; tests never send real email or write Notion.
