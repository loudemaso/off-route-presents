# Hide from Gallery: staged contract

On `feature/gallery`, Media's exact checkbox `Hide from Gallery` is serialized as public boolean `hideFromGallery`. Missing or unchecked means false. Checked items are omitted from the main `/gallery/` archive only; linked Event, Artist and Post galleries and Cover Media resolution retain access to the published asset.

`Media Purpose = Cover only` remains separate: these records are excluded from all public Gallery placements, while remaining usable as covers. Draft/Archived status still removes a record from the published catalog. No checkbox can publish a Draft or override purpose.

Sort is unchanged: optional numeric Display Order ascending first; otherwise Notion page `created_time` descending, then ID for a deterministic tie. `last_edited_time` and publication time do not supply `created`.

The current production publisher/catalog does not read or serialize this checkbox. A later, separately authorized production release of the compatible publisher and catalog is required, followed by publication/republication of affected Media rows. The protected branch reads only that production-backed published catalog. Until cutover, changing the checkbox in Notion cannot affect the hosted branch through this new code; previews never read Notion directly or receive its credentials.

Tests use fake Notion rows, fixture bytes, an in-memory store, the actual public catalog handler, and the actual branch reader/render handler. No real Media was published, toggled or migrated and no production storage/configuration was changed.
