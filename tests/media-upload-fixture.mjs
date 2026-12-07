import { MemoryStore } from "./helpers.mjs";
import { createNotionClient } from "../media-import.mjs";
export const testSources = {
  media: "11111111-1111-4111-8111-111111111111",
  events: "22222222-2222-4222-8222-222222222222",
  artists: "33333333-3333-4333-8333-333333333333",
  posts: "44444444-4444-4444-8444-444444444444",
};
export const relationID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const testEnv = {
  CONTEXT: "branch-deploy",
  BRANCH: "feature/gallery",
  MEDIA_UPLOAD_TEST_ENABLED: "isolated",
  MEDIA_UPLOAD_IDENTITY_READY: "invite-only",
  MEDIA_UPLOAD_TEST_NOTION_TOKEN: "fake-isolated-test-token",
  MEDIA_UPLOAD_TEST_SOURCES: JSON.stringify(testSources),
};
export function intakeFixture(sources = testSources) {
  const store = new MemoryStore(),
    rows = [],
    calls = [],
    files = [];
  let failSend = false,
    failCreate = false,
    ambiguousCreate = false;
  const fetchImpl = async (url, options) => {
    const path = new URL(url).pathname.replace("/v1/", "");
    const body =
      options.body instanceof FormData
        ? options.body
        : options.body
          ? JSON.parse(options.body)
          : null;
    calls.push({ path, body, headers: options.headers });
    if (path.startsWith("data_sources/")) {
      const source = path.split("/")[1];
      if (source === sources.media)
        return Response.json({
          results: rows.filter(
            (row) =>
              row.properties["Import ID"].rich_text[0].text.content ===
              body.filter.rich_text.equals,
          ),
          has_more: false,
        });
      return Response.json({
        results: [
          {
            id: relationID,
            parent: { data_source_id: source },
            properties: {
              Name: { title: [{ plain_text: "Test <night> & friends" }] },
              Status: { status: { name: "Published" } },
            },
          },
          {
            id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            parent: { data_source_id: source },
            properties: {
              Name: { title: [{ plain_text: "Private draft" }] },
              Status: { status: { name: "Draft" } },
            },
          },
        ],
        has_more: false,
      });
    }
    if (path === "file_uploads") return Response.json({ id: "upload-test" });
    if (path === "file_uploads/upload-test/send") {
      if (failSend) {
        failSend = false;
        return new Response(null, {
          status: 429,
          headers: { "Retry-After": "1" },
        });
      }
      files.push(Buffer.from(await body.get("file").arrayBuffer()));
      return Response.json({ status: "uploaded" });
    }
    if (path === "file_uploads/upload-test/complete") return Response.json({status:"uploaded"});
    if (path === "pages") {
      if (failCreate) {
        failCreate = false;
        throw Error("network lost");
      }
      rows.push({
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        properties: body.properties,
      });
      if (ambiguousCreate) {
        ambiguousCreate = false;
        throw Error("response lost after commit");
      }
      return Response.json(rows.at(-1));
    }
    throw Error("Unexpected fake request " + path);
  };
  return {
    store,
    rows,
    calls,
    files,
    clientFactory: (token) => createNotionClient(token, fetchImpl),
    failSend: () => (failSend = true),
    failCreate: () => (failCreate = true),
    ambiguousCreate: () => (ambiguousCreate = true),
  };
}

export const testBuild = {
  context: "branch-deploy",
  branch: "feature/gallery",
  siteId: "c6219a62-546a-47c1-8bc1-d670378ec22c",
  deployId: "fixture-deploy",
  commit: "fixture-commit",
};

export const testRuntime = {
  user: { id: "fixture-team" },
  deploy: { id: testBuild.deployId, context: "branch-deploy" },
  site: { id: testBuild.siteId },
};

// Drive the deployed chunk contract through fake storage and fake Notion.
export async function uploadChunkFixture(bytes, { env = testEnv, sources = testSources, filename = "test.png", context = testRuntime } = {}) {
  const { createChunkAPI } = await import("../media-upload-chunks.mjs");
  const { fingerprint } = await import("../media-import.mjs");
  const f = intakeFixture(sources), temp = new MemoryStore();
  temp.list = async function* () { yield { blobs: [...temp.values.keys()].map(key => ({ key })) }; };
  const handler = createChunkAPI({ env, build: testBuild, identity: async () => ({ id: "website-fixture" }), storeFactory: () => temp, receiptFactory: () => f.store, clientFactory: f.clientFactory });
  const req = (action, body, method = "POST") => new Request("https://preview.example/api/media-upload/chunks/" + action, { method, headers: { origin: "https://preview.example", "content-type": Buffer.isBuffer(body) ? "application/octet-stream" : "application/json" }, ...(body === undefined ? {} : { body: Buffer.isBuffer(body) ? body : JSON.stringify(body) }) });
  const started = await handler(req("start", { filename, size: bytes.length, hash: fingerprint(bytes) }), context);
  if (!started.ok) return { ...f, response: started, handler, req };
  const session = await started.json();
  for (let offset = 0, index = 0; offset < bytes.length; offset += session.chunkSize, index++) {
    const response = await handler(req("chunk?id=" + session.id + "&index=" + index, bytes.subarray(offset, offset + session.chunkSize), "PUT"), context);
    if (!response.ok) return { ...f, response, handler, req };
  }
  const response = await handler(req("process", { id: session.id }), context, { process: true });
  return { ...f, response, handler, req };
}
