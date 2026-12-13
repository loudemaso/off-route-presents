# Direct covers and the homepage photo

For an Artist, Event or Post, upload the main image to **Cover Image**. The Notion page cover is the fallback. If neither exists, the page has no main image. Gallery relations place images on detail pages independently.

## Choosing a banner after release

In Media, check **Homepage Banner** on a published photo. A wide photo with the subject near the center works best. Replace the upload or edit the direct image URL to change that photo. Refresh the homepage after the publishing webhook completes. No code deployment is required. Hide from Gallery affects only the main archive.

Only successfully published photos qualify. Videos and posters cannot supply a banner. Uncheck the selected photo or put it in Draft or Archived to restore the bundled forest image. A failed validation leaves the last good publication in place.

The production publisher selects a single photo in the same conditional write as the catalog update. Newer page revisions win, with the last committed selection winning an exact timestamp tie. The publisher then clears the previous checkbox in Notion if the published row has not changed. A failed writeback can retry on webhook redelivery. A protected preview only reads the public catalog. It cannot switch the production banner.

## Release checklist

1. Before release, preserve all direct uploads and existing Media links. The old production publisher still reads Cover Media and Media Purpose. The preview reads the production catalog, where stored visibility can differ from current Notion fields. The December 13 preview and public Gallery both showed 10 photos. Check the Copper Latch photo after release and resync it if missing.
2. Deploy the reviewed branch. All 11 previously published Cover only images are intended for Gallery. Stored galleryVisible flags no longer exclude them. Verify the main Gallery and related pages, including the effect of Hide from Gallery.
3. Republish the 15 formerly linked pages through the normal sync so their stored covers reflect the direct uploads. Compare the results and keep the original files. Retire Cover Media from Artists, Events and Posts and Media Purpose from Media once the old publisher is retired. Preserve Artists, Events and Posts relations on Media.
4. Test two published landscape photos in sequence. Verify only the second remains checked, refresh the homepage on desktop and mobile, then uncheck to confirm fallback. A choice made before the new publisher was live needs a fresh sync.
