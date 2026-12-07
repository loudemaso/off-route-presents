# Central cover media: staged branch implementation

This code is prepared on `feature/gallery`. It has not been released to production and does not migrate, publish or delete Notion content.

## Permanent direct-cover policy

Keep the Artists, Events and Posts `Cover Image` file properties and their existing uploads permanently. Optional `Cover Media` relations may coexist. Builds, deployment and the Notion integration must never rename, clear, retire or delete those direct fields or files. This policy is separate from the already removed Gallery-only fields. Cover selection precedence is unchanged.

## Contract

- Artists, Events and Posts may have one `Cover Media` relation to the existing Media data source (`sources.gallery`, unchanged ID). This is independent of Gallery relations/tags.
- A usable cover requires an accessible Media page in the correct data source, currently Published and not archived/trashed, plus its already-published, validated image in the catalog and media store. Videos, including videos with poster images, are not primary cover photos.
- The resolver reuses persisted image bytes. It never downloads a linked Draft upload or publishes a referenced row. Missing/empty/ambiguous relations, status/permission failures, unavailable images and API/store errors fall back to the content record's direct Cover Image, or its native page cover when the direct upload is unset. Existing behavior if neither exists is preserved. Existing Image Alt behavior on Artists/Events/Posts is unchanged.
- Prepared publication fingerprints include the resolved image, so republishing a parent detects Media changes even when the parent's own properties have not changed.
- Optional `Media Purpose` select value `Cover only` sets internal `galleryVisible: false`. These published records remain available for cover resolution but are excluded from the public gallery catalog and from related/global gallery rendering. Missing purpose or another value preserves current gallery behavior. This code does not create the select property. For the final schema, use `Gallery` and `Cover only`, retaining Gallery for existing editorial records.
- Inline body images are unchanged. The preview still uses only production's read-only published catalog and cannot publish or read Draft Notion rows.

## Migration and release dependencies

1. In Notion, create single-item Cover Media relations on all three content sources. Copy existing image/file property uploads into Media as Draft and keep all direct properties and uploads. Deduplicate intentionally reusable assets; do not infer Gallery tags from cover usage.
2. Add the optional Media Purpose select before publishing staged cover-only records; mark migrated covers Cover only. Existing Gallery records keep Gallery/default behavior. Main's old publisher does not understand this separation, so do not publish cover-only records against it.
3. Compare copied images, chosen primary covers, dimensions and captions with the originals. Preserve every direct Cover Image property and existing upload permanently. Additional image properties retain their distinct roles; a single Cover Media relation does not replace them.
4. Obtain Lou's separate production-release authorization, release compatible publisher/catalog/rendering code together, and keep direct-cover fallback. No production deployment is authorized in this round.
5. With an isolated Notion source and store, or after the separately authorized release, validate one image through Media publication first, parent publication second, then production catalog and protected preview. Today the hosted branch cannot show staged Draft relations through the production catalog; fake integration tests cover this path without live writes. Do not provide preview Notion credentials to bypass it.
6. Media updates/unpublishes do not automatically republish referencing pages: the existing webhook publishes only its changed entity. Until dependency fan-out/reconciliation is separately implemented and tested, explicitly republish referencing content after publishing/changing/removing Media. Stored page covers represent the last published snapshot, not live Draft uploads. Parent republishing rechecks current access/status and falls back when needed.
7. After any separately authorized release, verify cover selection and update/unpublish behavior while retaining the direct Cover Image fields and uploads permanently. No schema cleanup, rename, clear or deletion is part of deployment.

Tests use fake Notion responses, an in-memory store and image fixture bytes. They exercise publication, cover reuse and fallback, status/access/availability failures, dependency fingerprints, gallery exclusion, the actual branch reader, and unchanged inline post images. No real Notion content or production storage is written.
