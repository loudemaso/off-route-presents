import { getStore } from "@netlify/blobs";
import { local, checkStorage } from "../environment.ts";
export function appStore(name: string) {
  checkStorage();
  const port = Number(process.env.LOCAL_BLOBS_PORT);
  if (local && (!port || !process.env.LOCAL_BLOBS_TOKEN))
    throw Error("Start the local Blobs emulator");
  return getStore({
    name,
    consistency: "strong",
    ...(local
      ? {
          apiURL: "http://127.0.0.1:" + port,
          siteID: "local",
          token: process.env.LOCAL_BLOBS_TOKEN,
        }
      : {}),
  });
}
