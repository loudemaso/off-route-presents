// Server component: only this occurrence's rendered values cross the boundary.
import { fields } from "./fields";
import type { FieldProps } from "./field-body";
import { Slot } from "./field-slot";
export function Editable(props: FieldProps) {
  const { kind, value, appearance } = fields[props.field];
  return <Slot {...props} seed={value} kind={kind} appearance={appearance} />;
}
