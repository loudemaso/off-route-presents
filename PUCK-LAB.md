# Off Route React site preview

This branch is a standalone experiment. Keep it out of main and dev. Use a new change set for any production work.

## Try it

Open the [protected branch](https://puck-lab--off-route-presents.netlify.app/) and choose **Edit page**. Select the label or the text itself. Select text in a paragraph for rich formatting. **Save preview** stores only this field. **Cancel** discards a draft. Click a lock beside any label to change editor access immediately. The two headline fields start locked. Use **Done** to see the result without editing controls. **Reset** restores the original copy, current banner and starting locks.

Use **Editor · Brie** to try the restrictions. For an independent session, choose **Copy editor link** in the admin view and open that link in a different browser profile with authorized preview access. The link grants editing of unlocked fields in that one workspace. Keep it private. Start an edit there, lock the field in the admin window and try to save. The server should reject the write and leave the draft available to copy. A stale revision requires review. Reload to see fresh published data.

## What to check

- Change a show title on its detail page and return to Events. The list, homepage and related cards use the same workspace override for that record ID. The original slug and metadata stay anchored to the published record.
- Events, Artists and Posts headings are shared with their homepage sections. Other editable fields include schedule headings, gallery and contact headings, merch copy, post summaries and the original homepage fields. The gallery and details preserve the ordering, dates, ticket rules, artist links and media relationships from the public feed.
- The editor loads Puck on demand. The server renders the page and passes sections as React children. The app no longer extracts text from generated pages. Only published Notion article bodies and sanitized rich text use HTML. Files for the old site remain for reference and compatibility with the existing server functions. They are excluded from this branch’s deployment.
- The private routes /sign-in/, /reset-password/ and /media-upload/ retain their React screens and client logic. The approved account origin list excludes this lab. The live upload services and Netlify form registration are deliberately absent. Only test against isolated services. A preview is never evidence of a successful real login, email, upload or Notion save.

## Boundaries

- Each new browser profile gets its own workspace with randomly generated admin and editor credentials. Role names are simulations behind Netlify preview protection. No real website users are signed in or changed. Admin access is local to that browser profile. The restricted link contains only its editor credential in the fragment, which is removed on use.
- The Next.js server reads the existing versioned public catalog on request. Template copy and local brand assets come from this branch. Navigation, listings, details, gallery, account screens, receipt, metadata and the sitemap use React or Next.js routes. Newsletter validation and completion run locally without submitting an address. The banner picker uses photos from the current public catalog.
- Saves use a separate deploy-scoped Netlify Blobs store and conditional writes. A new deploy starts fresh. For local runs only, the store is in memory and resets when the process restarts. No live CMS mutations, form registration, or production functions are needed. The build refuses production and unrelated Netlify branches. The isolated functions directory excludes the original site handlers.
- For production, replace the workspace credentials with verified Identity-based roles, choose durable storage, and review the production publishing, image, form, Identity and upload handlers separately. Keep server-side authorization and validation on every update.

## Local checks

Use Node 24 and npm ci. Run npm run build and npm start, then npm test in another shell on the same machine. Use LAB_PORT to point tests at a different local port. npm run dev starts a development server. Local runs need network access to the public catalog and image CDN.
