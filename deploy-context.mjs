// Both nonproduction deploy types use bundled examples, never the live catalog.
export const isSamplePreview = (context) =>
  context === "deploy-preview" || context === "branch-deploy";
