# Deferred Notion publication feedback

This proposal remains separate from the React rollout. No schema change is part of the dev consolidation. Before implementation, use isolated Notion tables and verify publish, update, withdrawal, retries and failed delivery. Exclude feedback properties from the public catalog and prevent feedback-only webhook loops.

## What the editor sees after a future authorized rollout

Leave **Status** under editorial control. The website writes four separate Notion properties on Artists, Events, Posts and Media. Use the properties together. **Website check** remains a content check. Reporting starts when a notification reaches the publishing service, so an older confirmation can remain visible before delivery.

| Property | Meaning |
| --- | --- |
| Publication Status | Draft when offline, including an archived status. Syncing while preparing a changed publication. Live after a confirmed catalog write or matching existing publication. Issue when an operation fails. |
| Publication Notice | The latest failure, stage, table, record ID, source edit time, safe reason, effect on the site and resolution steps. Cleared on successful reconciliation. |
| Last Published | Time of the last successful catalog publish. Retained on withdrawal or failure. Blank when a historical time is unknown. |
| Published URL | Public detail page or relevant Media destination. Blank on withdrawal or when a hidden photo has no single public destination. |

When a validation check fails, correct the indicated property or page body and save. The last valid record stays online. A failure after the catalog commit can mean the content is already live. Check the URL first. If the notification never arrives, or if Notion is unreachable, a field cannot reliably report that outage. Check delivery history and private function logs by page ID. Retry failed infrastructure deliveries. Trashed pages cannot receive feedback.
