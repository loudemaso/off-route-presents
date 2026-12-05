# Off Route Presents

Notion edits content. GitHub owns code and brand assets. One Netlify project serves the website and receives authenticated publishing webhooks.

## Current architecture

- `published-content` in the production Netlify Blobs store is the only published dataset. It contains current records and revision-bearing unpublish markers. There is no build seed or per-record override layer.
- `/publish` validates one changed Notion record, copies its images to persistent storage, and atomically updates the dataset. Conditional writes retry concurrent changes; older revisions cannot replace newer ones.
- The page function reads the dataset once and renders only the requested page. Contact and invalid route shapes require no content reads.
- HTML uses `private, no-store`. After a webhook completes, the next page request sees the update. An already open page needs a refresh.
- CMS images use content-addressed `/content-images/` originals. Netlify Image CDN supplies responsive WebP derivatives, with lazy loading below the fold. Brand originals stay in `Resources/Brand/` unchanged.
- Functions deploy directly from `netlify/functions`. Each bundle contains only its imported code and dependencies. Build output contains only the design assets the site uses.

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

`npm ci && npm test` builds the static assets and runs the tests without credentials or network access. `npm run build` only prepares code assets; it never reads Notion or writes published content. Push code to `main` to deploy through the connected Netlify project.

Production uses `off-route-content-production`. Direct storage access and writes are restricted to production deployments. Hosted Branch Deploys and Deploy Previews fetch the shared published catalog server-side on every page request, with shared production media URLs and no per-deploy content copies. New branches inherit this reader; existing deploys made from older code must be redeployed with it. Local development and publishing tests use injected in-memory stores.

`NOTION_TOKEN` is used only by the publishing function. `PUBLISH_SECRET` authenticates `/publish`. Keep both in Netlify, never in source or browser code. The production website must remain public for Notion webhook delivery; the publisher itself requires its secret.

Content updates do not trigger builds. Requests, function execution, image transformations, bandwidth, and storage still consume hosting resources. HTML caching remains off; immutable content images remain cached.

The old GitHub Pages HTML, demo data, build staging, and migration code have been retired. There are no old-address redirects. Git history retains earlier versions. Public pages permit indexing. Placeholder social links and sample badges/ticket overrides have been removed.


## Signed automatic edit subscription

Activate a Notion integration subscription for `page.properties_updated`, `page.content_updated`, `page.deleted`, and `page.undeleted`. Its destination is `/notion-events/<NOTION_WEBHOOK_SETUP_SECRET>` on the production site. Set the randomly generated setup secret in Netlify's production environment first. The URL protects the initial one-time verification exchange; subsequent events also require a valid raw-body HMAC-SHA256 signature using Notion's verification token. The token is stored privately in Blobs with a create-only write. Retrieve it during setup using GET to the endpoint with `x-setup-secret`; retrieval closes permanently after the first signed event. Never put either secret in Git.

The handler fetches current page state, limits publication to the three content tables, and reuses `/publish` validation and conditional writes. It fingerprints properties and recursive body content before processing images, normalizing expiring Notion file URLs. Unchanged Notion uploads reuse stored media. Notion aggregates body events and later property edits over roughly a minute. No polling schedule, artificial sleep, production deploy, or AI call runs per edit. Transient failures return errors so Notion can retry; validation failures retain the last valid content and record a publishing error.

Image bounds: post cards 340px desktop / 300px mobile; artist cards 420px; event cards 440px; event detail posters at most 700px / 75vh; article images 600px / 70vh on mobile. Posters and article images use contain to preserve the full artwork; card photos use cover.

## Shared published-content API

`GET /api/published-content` (also HEAD) exports version 1 of the published catalog for hosted preview deployments. It is production-only and read-only. The response contains allowlisted public rendered fields and stable absolute media URLs, without raw snapshot metadata, reservations, fingerprints, webhook verification data or publishing error reports. It reads the existing production store with strong consistency and sends `Cache-Control: private, no-store`, so published Notion changes are available on the next preview page request without copying content or rebuilding previews.

Preview consumers fetch this endpoint server-side without cookies, Notion tokens or publishing secrets, and use production media URLs. No CORS or new credentials are needed. Preview write handlers reject requests before any external access. Keep Deploy all branches, production main, and nonproduction team sign-in unchanged. The read API is an application boundary; same-project Netlify functions still receive platform Blobs access. Stronger isolation against arbitrary preview code would require a separate publishing/storage project. The Gallery website interface remains unreleased; publishing support feeds the protected preview through the shared catalog.

## Connected Gallery content source

The [Gallery table](https://www.notion.so/42d2798711288151bc6be56f54e02663) lives under Off Route Presents. Its source ID is `42d27987-1128-8191-877a-000bee6a2fef`, registered alongside Artists, Events and Posts in `notion.mjs`. `NOTION_GALLERY_SOURCE` can override it, but no new environment variable is required. This identifier is not a credential. The table inherits the existing Off Route Presents Website and Netlify connections. The existing signed Notion page-edit subscription sends property/body changes to the same production publisher, which now recognizes Gallery.

Create one Draft per photo/video, add Upload or a Content Source URL, then link Events, Artists and Posts as needed. Cover Image supplies an optional video poster. Add alt text, caption, photographer credit and numeric Display Order (lower first). Review Website check, then change Status to Published; use Draft or Archived to remove it. Published Gallery records are included in the shared public catalog and the protected Gallery branch; the production Gallery interface remains unreleased. The Gallery publisher requires media as well as Name. No example media was published during setup.
