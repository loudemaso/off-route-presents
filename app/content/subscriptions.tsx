"use client";
import {
  createContext,
  useContext,
  useSyncExternalStore,
  useCallback,
  useLayoutEffect,
  useState,
} from "react";
import { type Key, base, content } from "../fields";
import { createFieldStore, type Controls } from "./field-store";
export const FieldContext = createContext<ReturnType<
  typeof createFieldStore
> | null>(null);
const empty: Key[] = [];
export function usePageFields() {
  const [store] = useState(createFieldStore);
  const mounted = useSyncExternalStore(store.watch, store.scope, () => empty);
  return { store, mounted };
}
export function useControls(key: Key) {
  const store = useContext(FieldContext);
  return useSyncExternalStore(
    useCallback((fn) => store?.subscribe(key, fn) ?? (() => {}), [store, key]),
    () => store?.get(key) ?? null,
    () => null,
  );
}
export function useField(key: Key) {
  const ctx = useControls(key);
  return { editing: !!ctx?.editing, value: content(ctx?.state ?? base, key) };
}
export function usePublishControls(
  store: ReturnType<typeof createFieldStore>,
  controls: Controls,
) {
  useLayoutEffect(() => {
    store.update(controls);
  });
}
