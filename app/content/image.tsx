import type { Key } from "../fields";
export function usePicture(key: Key, src: string) {
  return src.startsWith("media:")
    ? "/api/fields?" + new URLSearchParams({ key, src })
    : src;
}
