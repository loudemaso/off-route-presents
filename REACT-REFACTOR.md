# Off Route React site preview

This branch is a standalone experiment. Keep it out of main and dev. Use a new change set for any production work.

## Try it

Open the [protected branch](https://react-refactor--off-route-presents.netlify.app/) and choose **Edit**. With a mouse, hover over outlined copy to see its key in the toolbar and click once to edit. On touchscreens, tap once to show the key and tap the same field again to edit. Tapping another field selects it instead. Keyboard users can focus a field to see its key and press Enter or Space to edit. The toolbar keeps the active key visible until you save or cancel. A locked field stays read-only for editors. Headings use native text inputs. Descriptions use expanding text areas and save as plain text. About, Founder and Collective paragraphs load Tiptap on demand. Select text to apply bold, italic, underline, strikethrough or a link. Use a full https://, http:// or mailto: address and choose **Apply**. **Save preview** stores only this field. **Cancel** discards a draft. Click the toolbar lock beside the key to change editor access immediately. The two headline fields start locked. Use **Done** (the left checkmark) to leave Edit. During a draft the left X cancels and the right checkmark saves. **Reset preview** in the admin profile menu restores the original page copy and starting locks after confirmation.

While Edit is on, only outlined Fields, their editing tools and the floating toolbar accept input. Scroll normally. **Done** or **View as → Visitor** restores page interactions in place. This applies to both preview roles. Keep new page controls outside `.lab-field` and `.lab-bar` so they inherit this behavior automatically.

Tap the profile on the right of the floating toolbar and use **View as** → **Editor · Brie** to try the restrictions. For an independent session, choose **Copy editor link** in the admin view and open that link in a different browser profile with authorized preview access. The link grants editing of unlocked fields in that one workspace. Keep it private. Start an edit there, lock the field in the admin window and try to save. The server should reject the write and leave the draft available to copy. For unlocked copy, the last successful save wins, even if another person edited the same field. Only the selected value changes. The database records changes. The editor has no undo button for saved changes. Reset is a separate owner action and refuses to discard unseen changes. Reload to see fresh published data.

## Component permissions

In the admin preview, enter **Edit** and hover over a Field or tap once. Click its key in the floating toolbar to open **Editor permissions**. The lock beside the key still toggles a single Field. If the lock is inherited, it opens the permission panel so you can see where it came from.

- **Field** affects just that property. A link or picture is always one unit.
- **Component** affects one stable instance, such as `collective.lou` or the shared `global.footer`.
- **Type** affects every instance of the indicated type in this workspace, including future instances. The number beside the type is the count of registered instances.

All applicable locks must be open for an editor to save. Removing a parent lock preserves individual locks. Admins retain editing privileges. Changing roles never changes stored permissions. **Reset preview** restores all defaults and starting locks in this workspace. The API checks current permissions again on every save. The history table records accepted actions including resets. There is no history browser or undo UI.

## Cards, links and pictures

- Select an outlined Collective name, role, bio, photo or link. Each card retains a stable key even if its name changes. The two email links under Jacob have independent keys. A link saves display text and URL as one change. Supported destinations include HTTP(S), mailto, tel, site paths beginning with one slash and page anchors. Test links after leaving Edit.
- Select a Collective picture or Brie’s founder portrait, choose a photo from the device, review alt text and add any credit. A new upload clears the prior credit. **Original** loads the bundled default into the draft. **Cancel** discards it and **Save** commits it. Changing the founder caption back to Brie restores the handwritten mark. The two logos can also be changed separately.
- The browser decodes supported raster files up to 25 MB, resizes to at most 1440 pixels per side and re-encodes them to fit each 300,000-character Field. Only the resized copy, alt text and credit go to the preview workspace. Use the CMS for full media libraries. The server validates the Field key, permissions, destination format or raster type and dimensions before storing an override.
- Footer changes appear throughout the workspace, including detail pages. Template labels like event facts are shared across their respective pages. Use the profile’s **More fields** list for content that may be hidden, including gallery viewer labels, newsletter success, error pages and empty states.
- Keep the header, account UI, authentication and media management controls outside the public editor. A CMS-owned link, including a ticket or artist link, has no Field for its label or destination. Even the owner cannot save unknown keys.

## Account toolbar

[AccountToolbar](app/account-toolbar.tsx) is a client component with two independent inputs. Its styles are in [account-toolbar.css](app/account-toolbar.css).

- The account provider in [identity.tsx](app/identity.tsx) supplies a verified website name or email and sign-out actions. A signed-in account can open Media upload or log out from its profile. Routes without page editing show just the account controls when signed in. The team sign-in protecting the preview is separate from website Identity.
- [Editor](app/editor.tsx) supplies preview controls, permissions, the selected key, and any draft. Lou and Brie are simulated roles with local portraits. A preview link never grants website permissions. A verified name never grants edit access. Keep new controls in the toolbar and pass in their allowed actions rather than exposing session credentials.
- The first touch selects a key and can preload formatting code. It does not mount an input, focus a text editor or save anything. A second tap on that key starts editing, provided it is unlocked for that role. On an actual phone verify that the keyboard stays closed after selection and opens after the second tap, including a first-time formatted edit. Check that the floating controls stay above the keyboard.
- Test the profile menu with Escape, outside taps and a narrow display. Verified account actions require an authorized website session. Keep preview login restrictions in place.

## Registering content

[The component registry](app/fields.ts) is shared by React, validation, the server and the migration generator. Each declaration has a type, a stable content ID and named properties. Keys come from the instance ID and property name. JSX position, display copy, function names and useId never identify stored data. An explicit alias preserves each existing footer key under the shared footer instance.

Add one declaration to the components list. For example, a new person card uses the existing card schema and automatically renders in declaration order.

```ts
personCard(
  "collective.example",
  picture("example.jpg", "Portrait of the new collaborator"),
  label("Example"),
  label("Photographer"),
  label("A short bio.", 1200),
  { portfolio: link("Portfolio", "https://example.org/") }
)
```

Bundle an actual image for the card or reuse an existing asset. Use a stable lowercase identifier, independent of display names. The card maps all supplied link slots automatically. For a new layout, declare its properties with `defineComponent` and bind its generated keys to `Editable`. For example, `instances["homepage.hero"].keys.title` is the typed key for that title. A repeated render can intentionally share one Field. Use a different instance ID for independent content.

Run `npm run register`, or use a local build or dev start, to generate the incremental SQL migration. Include it in the commit. Netlify checks the manifest and applies committed migrations during deployment. Registration only inserts missing definitions. It never changes a workspace. The generator rejects accidental changes to published definitions. Renames and schema changes need an explicit migration and compatible registry update. Preserve old migrations. Removing a declaration leaves its data archived and excludes the key from the write API.

Only site-owned properties enter this registry. Use the CMS components directly for Notion data, links and their labels. Leave the header, app controls and computed values outside the registry. The Notion Homepage Banner flag still selects the hero image.

## What to check

- Run `npm run test:migration` to upgrade an isolated database from the first schema. It checks existing content, photos, links, locks, revision numbers and credentials, then replays the registration SQL and compares every registered Field.
- In an admin preview, lock a person card, then lock the entire PersonCard type. Releasing the type must leave that person locked. Check the result in an invited session and make sure the footer lock follows you between pages.

- Replace a card image, then cancel. Check that the saved image and credit return. Save a different image, reload and check its alt text and credit. Verify the founder Polaroid and card crop at phone and desktop widths.
- Update a footer link and open an artist detail page. Check the shared result, the unchanged header and the untouched CMS links. Verify the browser refuses unsafe schemes, and that locking a picture or link blocks both parts of the Field for editors.

- Before Edit, enter a sample address in the newsletter box. In Edit, check that Tab stays within Fields and the toolbar. Newsletter text should be editable but the form should not submit. Navigation, galleries and CMS links should stay inert while scrolling works. Leave Edit and verify the address remains, the menu opens and ordinary links work. On Gallery, verify a tile opens only after leaving Edit.
- With Edit on, hover from the hero title to the accent with a mouse. Check that the toolbar follows the pointer. Click once and move across another field. The toolbar should keep the key of the open draft.
- On a touchscreen, tap the title, then the accent. Only the toolbar key and the highlighted outline should change. Tap the accent again to open it. Cancel, switch to the editor role and verify that two taps on a locked field show its key without opening it.

- Edit `homepage.artists.title`, then check the Artists page. Its original heading and artist names should remain intact.
- Try `homepage.hero.title` and `homepage.hero.accent` as the editor. Both start locked. The admin can unlock either independently.
- Try an edit in an invited browser, then lock that field in the admin browser before saving the edit. The API must refuse the change and keep the editor’s draft visible.
- Change a description and cancel. The original text should return. Format text in `homepage.about.body`, save the preview, and reload in the same browser. The formatting should persist. Use **Reset** to discard all changes in this workspace.
- Check the browser network panel. Editing headings or descriptions should load no rich-text editor code. The first formatted selection on touch or first formatted edit with a mouse should load the editor code once.
- The private routes /sign-in/, /reset-password/ and /media-upload/ retain their React screens and client logic. The approved account origin list excludes this lab. The live upload services and Netlify form registration are deliberately absent. Only test against isolated services. A preview is never evidence of a successful real login, email, upload or Notion save.

## Boundaries

- A new profile creates its own workspace with a random admin credential and a derived editor credential on the first save, lock change or explicit invitation. Browsing needs no new stored records. Saving the default value removes the override. Role names are simulations behind Netlify preview protection. No real website users are signed in or changed. Admin access is local to that browser profile. The restricted link contains only its editor credential in the fragment, which is removed on use.
- The Next.js server reads the existing versioned public catalog on request. Template copy and local brand assets come from this branch. Navigation, listings, details, gallery, account screens, receipt, metadata and the sitemap use React or Next.js routes. Newsletter validation and completion run locally without submitting an address.
- Saves use the preview database described below. No live CMS mutations, form registration, or production functions are needed. The build refuses production and unrelated Netlify branches. The isolated functions directory excludes the original site handlers.
- For production, replace the workspace credentials with verified Identity-based roles, use a shared production workspace with server-rendered reads, and review the production publishing, image, form, Identity and upload handlers separately. Keep server-side authorization and validation on every update.

## How Fields persist

[Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/) hosts PostgreSQL. GitHub holds the [schema migration](netlify/database/migrations/0001_content_fields.sql), page components and typed defaults. Netlify applies pending migrations on deployment. The server obtains the connection from the runtime. Keep the connection string out of the repository, browser and logs.

- The editor calls the uncached `/api/preview` route to read and write data. An existing Field's value or lock can change without a commit, build, deploy or Notion webhook. New component placements, keys, types and validation rules still ship as code.
- PostgreSQL stores a shared catalog in `site_components` and `site_fields`. Each deployment reads that catalog into server memory on demand. The first paint can use the matching code defaults. A catalog read needs no workspace. A saved workspace value takes precedence over its registered default.
- `component_locks` records workspace-level denials by stable instance ID or type. The server derives these IDs from the requested Field and never accepts an arbitrary group ID.
- Each changed Field occupies one `content_fields` row per site and workspace. The dot key supplies the page. Null values inherit defaults. The timestamp and role on that row describe the latest change. The append-only application log in `content_history` records the original overrides and later saves, locks and resets. It contains previous content, including resized photos, and never stores credentials. The separate `field_workspaces` table holds token hashes and a revision counter.
- A single SQL statement checks the revision and applies exactly one change or resets that workspace. A competing save causes the route to read the current permissions again. Stale resets are refused. Storage failures return an error and leave the draft available.
- The saving browser receives the new state immediately. Invited editors see changes on refresh, focus or the next idle poll. Other workspaces keep their own copy. The browser stores access under a stable key independent of the deployment.
- The component catalog upgrade keeps existing PostgreSQL workspaces and credentials. It does not import older deploy-scoped Blob edits. Treat preview data as temporary. If Netlify replaces or removes the database branch, its workspace data may disappear. A future production release needs a separate review, shared reads and real account authorization. Production catalog and media storage remain unchanged.

## Local checks

Use Node 24 and npm ci. Run npm run build and npm start, then npm test in another shell on the same machine. Use LAB_PORT to point tests at a different local port. npm run dev starts a development server. The start and dev scripts launch Netlify’s local PostgreSQL emulator in the ignored .netlify/local-fields directory and apply pending migrations. Run one local server at a time. Save text, change its lock, stop and restart the server, then reload the same browser profile to verify persistence. Local runs need network access to the public catalog and image CDN.

## Publication feedback on this branch

[Publishing and migration notes](MIGRATION.md) list all ten deployed functions, the write paths, schema setup and remaining release work. This branch excludes the production handlers and provides an isolated test suite. Run `npm run test:publisher` for the publishing checks without a running server or credentials.
