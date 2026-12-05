// Only hosted preview contexts may consume the public production catalog.
export const isPreviewDeploy = (context) =>
  context === "deploy-preview" || context === "branch-deploy";
