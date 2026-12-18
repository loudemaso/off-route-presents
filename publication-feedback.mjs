import { SITE_ORIGIN } from "./shared-catalog.mjs";
import { ContentValidationError } from "./validation.mjs";

// Editorial Status belongs to the user. Only the publisher writes the outcome.
export const feedbackSchema = {
  "Publication Status": {
    select: {
      options: [
        { name: "Draft", color: "gray" },
        { name: "Syncing", color: "yellow" },
        { name: "Live", color: "green" },
        { name: "Issue", color: "red" },
      ],
    },
  },
  "Publication Notice": { rich_text: {} },
  "Last Published": { date: {} },
  "Published URL": { url: {} },
};
export const feedbackFields = Object.keys(feedbackSchema);
export function feedbackOnly(page, changed) {
  if (!Array.isArray(changed) || !changed.length) return false;
  const ids = feedbackFields
    .map((name) => page.properties[name]?.id)
    .filter(Boolean);
  return changed.every((id) => ids.includes(id));
}

export function publicationURL(kind, item) {
  if (!item) return null;
  if (kind !== "gallery")
    return SITE_ORIGIN + "/" + kind + "/" + item.slug + "/";
  if (item.homepageBanner) return SITE_ORIGIN + "/";
  return item.hideFromGallery ? null : SITE_ORIGIN + "/gallery/";
}

const readText = (field) =>
  (field?.rich_text || [])
    .map((t) => t.plain_text ?? t.text?.content ?? "")
    .join("");
export function feedbackPatch(page, state, { notice = "", at, url } = {}) {
  if (page.archived || page.in_trash) return {};
  const current = page.properties;
  const patch = {};
  if (current["Publication Status"]?.select?.name !== state)
    patch["Publication Status"] = { select: { name: state } };
  if (state !== "Syncing" && readText(current["Publication Notice"]) !== notice)
    patch["Publication Notice"] = {
      rich_text: notice ? [{ text: { content: notice } }] : [],
    };
  if (
    state === "Live" &&
    at &&
    Date.parse(current["Last Published"]?.date?.start) !== Date.parse(at)
  )
    patch["Last Published"] = { date: { start: at } };
  if (url !== undefined && (current["Published URL"]?.url ?? null) !== url)
    patch["Published URL"] = { url };
  return patch;
}

// Validation messages are produced by our own rules. Never copy raw transport
// exceptions, header values, response bodies or signed media URLs into Notion.
export function issueNotice(error, { page, kind, stage, committed }) {
  const invalid = error instanceof ContentValidationError;
  const status = /^(?:Notion |Image download failed: HTTP )(\d{3})\b/.exec(
    error.message,
  )?.[1];
  const detail = invalid
    ? error.message.replace(/https?:\/\/\S+/gi, "[URL removed]")
    : status
      ? "Upstream HTTP " + status
      : "The operation did not complete";
  const hint = /slug/i.test(detail)
    ? "Use a unique Slug with lowercase letters, digits and hyphens."
    : /image|upload|video/i.test(detail)
      ? "Check the upload format, file access and Content Source URL."
      : /block/i.test(detail)
        ? "Replace the unsupported block with a supported block and save."
        : invalid
          ? "Correct the indicated fields and save the record again."
          : "Check the function logs for this page and stage. Verify service access, quota and feedback field types, then retry.";
  return [
    invalid ? "Publication validation failed" : "Publication operation failed",
    "Stage: " + stage,
    "Table: " + kind,
    "Page: " + page.id,
    "Source edit: " + page.last_edited_time,
    "Reason: " + detail,
    committed
      ? "Catalog committed. Follow-up work is incomplete."
      : invalid
        ? "This edit was not applied. The last valid publication, if any, remains available."
        : "Delivery unconfirmed. Check the published page before retrying.",
    "Next step: " + hint,
  ]
    .join("\n")
    .slice(0, 1900);
}
