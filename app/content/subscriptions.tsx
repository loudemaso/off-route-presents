"use client";
import {
  createContext,
  useContext,
  useSyncExternalStore,
  useCallback,
  useLayoutEffect,
  useState,
} from "react";
import type { Key, State } from "../fields";
import { widgetCopy } from "../widget-copy";
import { createFieldStore, type Controls } from "./field-store";
export const PublicContext = createContext<State["edits"]>({});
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
export function useField(key: keyof typeof widgetCopy) {
  const ctx = useControls(key);
  const initial = useContext(PublicContext);
  return {
    editing: !!ctx?.editing,
    value:
      ctx?.state.edits[key] ??
      ctx?.state.defaults[key] ??
      initial[key] ??
      widgetCopy[key],
  };
}
export function usePublishControls(
  store: ReturnType<typeof createFieldStore>,
  controls: Controls,
) {
  useLayoutEffect(() => {
    store.update(controls);
  });
}
