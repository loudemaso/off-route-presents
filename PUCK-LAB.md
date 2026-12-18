# Off Route homepage editing preview

This branch is a standalone experiment. Keep it out of main and dev. Use a new change set for any production work.

## Try it

Open the protected branch URL and choose **Edit page**. Select the label or the text itself. Select text in a paragraph for rich formatting. **Save preview** stores only this field. **Cancel** discards a draft. Click a lock beside any label to change editor access immediately. The two headline fields start locked. Use **Done** to see the result without editing controls. **Reset** restores the original copy, current banner and starting locks.

Use **Editor · Brie** to try the restrictions. For an independent session, choose **Copy editor link** in the admin view and open that link in a different browser profile with authorized preview access. The link grants editing of unlocked fields in that one workspace. Keep it private. Start an edit there, lock the field in the admin window and try to save. The server should reject the write and leave the draft available to copy. A stale revision requires review. Reload to see fresh published data.

## Boundaries

- Each new browser profile gets its own workspace with randomly generated admin and editor credentials. Role names are simulations behind Netlify preview protection. No real website users are signed in or changed. Admin access is local to that browser profile. The restricted link contains only its editor credential in the fragment, which is removed on use.
- The Next.js server reads the existing versioned public catalog on request. Template copy and local brand assets come from this branch. The legacy server renderer still supplies the read-only sections and baseline copy. Links to other pages open the existing public site. The newsletter cannot submit. The banner picker uses photos from the current public catalog.
- Saves use a separate deploy-scoped Netlify Blobs store and conditional writes. A new deploy starts fresh. For local runs only, the store is in memory and resets when the process restarts. No live CMS mutations, form registration, or production functions are needed. The build refuses production and unrelated Netlify branches. The isolated functions directory excludes the original site handlers.
- For production, replace the workspace credentials with verified Identity-based roles, choose durable storage, and migrate remaining template sections. Keep server-side authorization and validation on every update.

## Local checks

Use Node 24 and npm ci. Run npm run build and npm start, then npm test in another shell on the same machine. Use LAB_PORT to point tests at a different local port. npm run dev starts a development server. Local runs need network access to the public catalog and image CDN.
