# Hide from Gallery: publishing contract

The released publisher supports this contract: Media's exact checkbox `Hide from Gallery` is serialized as public boolean `hideFromGallery`. Missing or unchecked means false. Checked items are omitted from the main `/gallery/` archive only; linked Event, Artist and Post galleries retain access to the published asset. Homepage Banner is independent of the archive checkbox.

Every published Media record is eligible, including records previously marked Cover only. Draft and Archived records are excluded. Gallery tags do not assign page covers.

Sort is unchanged: optional numeric Display Order ascending first; otherwise Notion page `created_time` descending, then ID for a deterministic tie. `last_edited_time` and publication time do not supply `created`.

The compatible publisher/catalog was released to production with Gallery. Existing saved records are unchanged until their next publication/republication. The checkbox does not trigger a build; the existing signed Notion webhook publishes changed records. Preview rendering continues to use the read-only production catalog. No deployment publishes Drafts or migrates existing records.

Tests use fake Notion rows, fixture bytes, an in-memory store, the actual public catalog handler, and the actual branch reader/render handler. No real Media was published, toggled or migrated and no production storage/configuration was changed.
