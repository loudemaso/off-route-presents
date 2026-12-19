"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { sharedEditing } from "../preview-config";
import { request, type Session } from "./transport";
import type { Key } from "../fields";
export const MediaContext = createContext<Session | null | undefined>(null);
// Never expose a workspace token in a URL or share authenticated media via a CDN.
export function usePicture(key: Key, src: string) {
  const session = useContext(MediaContext);
  const [resolved, set] = useState<{ src: string; url: string }>();
  useEffect(() => {
    if (sharedEditing || !session || !src.startsWith("media:")) return;
    const controller = new AbortController();
    let url: string | undefined;
    request(
      { action: "media", key, src, id: session.id, token: session.token },
      controller.signal,
    )
      .then(async (r) => {
        if (!r.ok || !r.headers.get("content-type")?.startsWith("image/"))
          throw Error("Image unavailable");
        const blob = await r.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        set({ src, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) set(undefined);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, src, session]);
  if (sharedEditing && src.startsWith("media:"))
    return "/api/fields?" + new URLSearchParams({ key, src });
  return !src.startsWith("media:")
    ? src
    : resolved?.src === src
      ? resolved.url
      : undefined;
}
