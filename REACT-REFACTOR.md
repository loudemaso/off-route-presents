# Off Route React site preview

This branch is a standalone experiment. Keep it out of main and dev. Use a new change set for any production work.

## Try it

Open the [protected branch](https://react-refactor--off-route-presents.netlify.app/) and choose **Edit page**. In standard mode, click or tap outlined copy, or focus a field and press Enter or Space. Its dot key and lock appear beside Save. Choose **Inspect fields** to display all keys and locks on the page. A locked field stays read-only for editors. Headings use native text inputs. Descriptions use expanding text areas and save as plain text. About, Founder and Collective paragraphs load Tiptap on demand. Select text to apply bold, italic, underline, strikethrough or a link. Use a full https://, http:// or mailto: address and choose **Apply**. **Save preview** stores only this field. **Cancel** discards a draft. Click a lock beside any key to change editor access immediately. The two headline fields start locked. Use **Done** to see the result without editing controls. **Reset** restores the original page copy and starting locks.

Use **Editor · Brie** to try the restrictions. For an independent session, choose **Copy editor link** in the admin view and open that link in a different browser profile with authorized preview access. The link grants editing of unlocked fields in that one workspace. Keep it private. Start an edit there, lock the field in the admin window and try to save. The server should reject the write and leave the draft available to copy. For unlocked copy, the last successful save wins, even if another person edited the same field. Only the selected value changes. There is no undo history after saving. Reset is a separate owner action and refuses to discard unseen changes. Reload to see fresh published data.

## Opting in a component

In a page wrapped by `Editor`, use `Editable` only for copy owned by the page. A single entry in [app/fields.ts](app/fields.ts) supplies the default value and validation rule. Choose `title`, `description` or `formatted` for plain headings, short text or rich paragraphs. The same list controls which keys the server will save and lock. There is no separate label. The full `page.section.field` key appears on selection or in Inspect fields and identifies both the stored override and the lock. Keep it stable when changing the wording.

```tsx
<Editable field="homepage.artists.title" as="h2" />
```

The Artists heading on the homepage can change independently of `artists.hero.title` on the Artists page. Each has its own lock. Keep every roster card and its links bound directly to the published catalog. Artist, event and post detail routes have no editor. The Notion Homepage Banner flag selects the hero image. Removing a field means removing its declaration and component use together.

## What to check

- Edit `homepage.artists.title`, then check the Artists page. Its original heading and artist names should remain intact.
- Try `homepage.hero.title` and `homepage.hero.accent` as the editor. Both start locked. The admin can unlock either independently.
- Try an edit in an invited browser, then lock that field in the admin browser before saving the edit. The API must refuse the change and keep the editor’s draft visible.
- Change a description and cancel. The original text should return. Format text in `homepage.about.body`, save the preview, and reload in the same browser. The formatting should persist. Use **Reset** to discard all changes in this workspace.
- Check the browser network panel. Editing headings or descriptions should load no rich-text editor code. The first formatted field should load the editor once.
- The private routes /sign-in/, /reset-password/ and /media-upload/ retain their React screens and client logic. The approved account origin list excludes this lab. The live upload services and Netlify form registration are deliberately absent. Only test against isolated services. A preview is never evidence of a successful real login, email, upload or Notion save.

## Boundaries

- A new profile creates its own workspace with randomly generated admin and editor credentials on the first save, lock change or explicit invitation. Browsing needs no new stored records. Saving the default value removes the override. Role names are simulations behind Netlify preview protection. No real website users are signed in or changed. Admin access is local to that browser profile. The restricted link contains only its editor credential in the fragment, which is removed on use.
- The Next.js server reads the existing versioned public catalog on request. Template copy and local brand assets come from this branch. Navigation, listings, details, gallery, account screens, receipt, metadata and the sitemap use React or Next.js routes. Newsletter validation and completion run locally without submitting an address.
- Saves use a separate deploy-scoped Netlify Blobs store and conditional writes. A new deploy starts fresh. For local runs only, the store is in memory and resets when the process restarts. No live CMS mutations, form registration, or production functions are needed. The build refuses production and unrelated Netlify branches. The isolated functions directory excludes the original site handlers.
- For production, replace the workspace credentials with verified Identity-based roles, choose durable storage, and review the production publishing, image, form, Identity and upload handlers separately. Keep server-side authorization and validation on every update.

## Local checks

Use Node 24 and npm ci. Run npm run build and npm start, then npm test in another shell on the same machine. Use LAB_PORT to point tests at a different local port. npm run dev starts a development server. Local runs need network access to the public catalog and image CDN.

## Publication feedback on this branch

[Publishing and migration notes](MIGRATION.md) list all ten deployed functions, the write paths, schema setup and remaining release work. This branch excludes the production handlers and provides an isolated test suite. Run `npm run test:publisher` for the publishing checks without a running server or credentials.
