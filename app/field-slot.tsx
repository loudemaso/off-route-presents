"use client";
import { createContext, useContext, type ComponentType } from "react";
import { useControls } from "./content/subscriptions";
import { FieldBody, type Display, type FieldProps } from "./field-body";
import { widgetCopy } from "./widget-copy";
export { useField } from "./content/subscriptions";
export const EditingRenderer = createContext<ComponentType<FieldProps> | null>(
  null,
);
export function Slot({
  seed,
  kind,
  appearance,
  ...props
}: FieldProps & Display & { seed: string }) {
  const controls = useControls(props.field);
  const Edit = useContext(EditingRenderer);
  const original = controls?.state.defaults[props.field] ?? seed;
  if (Edit && controls?.editing) return <Edit {...props} />;
  return (
    <FieldBody
      {...props}
      kind={kind}
      appearance={appearance}
      editing={false}
      original={original}
      value={controls?.state.edits[props.field] ?? original}
    />
  );
}
export function Editable({
  kind = "label",
  ...props
}: FieldProps & { field: keyof typeof widgetCopy; kind?: "label" | "link" }) {
  return <Slot {...props} seed={widgetCopy[props.field]} kind={kind} />;
}
