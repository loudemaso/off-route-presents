# Off Route Presents

## Work and release boundaries

- Read README.md and the current task before changing the site. Start from the latest permanent `dev` branch. Preserve other work and keep one application with environment-specific configuration.
- Keep code, content, data and deployments for production untouched unless Lou explicitly authorizes a release. Use disposable accounts, CMS data, storage and uploads in tests. Never put credentials in this repo.
- Run `npm ci` with Node 24 and install the Python Playwright and Chromium versions from `.github/workflows/react-preview.yml`. Run `npm run verify` before promotion. Both release builds use local fixtures. Review the GitHub Actions **Site checks** job named `preview` for the exact candidate commit and confirm the Netlify dev deploy matches it.
- Release only with Lou's approval through a `dev` to `main` pull request. Check GitHub requires the passing `preview` job from GitHub Actions on `main`. If protection is missing, the check failed or the latest result is unavailable, stop promotion and report the gap. Never bypass checks, push directly to `main`, force-push or delete `dev`. Use a merge commit. Preserve existing stricter rules.

## In-place editing

- Register site-owned fields in `app/fields.ts` using stable keys. Run `npm run register` and commit new migrations. Keep historical migrations and existing keys intact. Use `Editable` from `app/site-field.tsx` for server components or the shared client slot in `app/field-slot.tsx`. Extend the shared renderer for new kinds. Keep account checks, locks and server validation in force.
- Public, Edit Mode, hover, touch selection and focused states must preserve the original semantic element, parent selectors, grid or flex slot, typography, wrapping, margins and adjacent elements. Draw hints without consuming layout space. Keep actual text in place, preserve rich formatting and allow content changes to reflow naturally. Avoid page-specific editing overrides, fixed dimensions and replacement form controls that change layout.
- Verify desktop, touch and keyboard behavior, including long copy, undo, cancel, save, reload and locked fields. Distinguish simulated touch from testing a physical device.

## Coverage is part of a change

- Run `npm run verify:dev` for the local dev release suite. The browser checks in `scripts/layout-tests.py` use the field registry, Next route manifest and fixture sitemap. Keep the checked job name stable. Never skip a failing check to get a green build.
- Add new routes and representative dynamic URLs in `scripts/layout_coverage.py`. Supply data in `scripts/fixture.cjs` and keep public URLs in the sitemap. Test each distinct placement, including adjacent content. Include dedicated selectors for non-text geometry.
- Every field must be exercised on desktop and touch. Prefer an inline fixture. For copy available only through conditional states, cover the actual state where possible and test the precise key via More fields. Document the reason for any such key. Never exempt a whole component or silently accept missing targets. Remove obsolete exceptions.
