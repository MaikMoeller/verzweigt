import { type FormEvent, useId, useState } from "react";
import {
  exclusiveScope,
  LABEL_DESCRIPTION_MAX,
  LABEL_NAME_MAX,
  LABEL_PRESETS,
  type LabelInput,
  type LabelScope,
  labelKeys,
  type ManagedLabel,
  normalizeColor,
} from "~/lib/labels.ts";
import { m } from "~/paraglide/messages.js";
import { createLabel, editLabel } from "~/server/fns/labels.ts";
import { LabelBadge } from "../IssueBits.tsx";
import { FormFooter } from "../settings/SettingsPanel.tsx";
import { useScopedAction } from "../settings/use-settings-action.ts";
import { Button } from "../ui/button.tsx";
import { CheckboxField, TextField } from "../ui/field.tsx";

const EMPTY: LabelInput = { name: "", color: "#207de5", description: "", exclusive: false, archived: false };

const toInput = (label: ManagedLabel): LabelInput => ({ ...label, color: `#${label.color}` });

/**
 * Anlegen oder Bearbeiten eines Labels, in der Liste. Die Farbe kommt aus der Palette von Forgejo, dem Farbwähler des
 * Browsers oder als Hex-Wert; die Vorschau zeigt das Label mit der Schrift, die labelColors nach Kontrast wählt.
 */
export function LabelForm({
  scope,
  label,
  onClose,
}: {
  scope: LabelScope;
  /** null legt ein neues an */
  label: ManagedLabel | null;
  onClose: () => void;
}) {
  const initial = label ? toInput(label) : EMPTY;
  const [draft, setDraft] = useState(initial);
  const save = useScopedAction(
    labelKeys(scope),
    (input: LabelInput) =>
      label
        ? editLabel({ data: { scope, id: label.id, label: input } })
        : createLabel({ data: { scope, label: input } }),
    onClose,
  );
  const set = <K extends keyof LabelInput>(key: K, value: LabelInput[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const color = normalizeColor(draft.color);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const valid = draft.name.trim() !== "" && color !== null;
  const scopeName = exclusiveScope(draft.name.trim(), draft.exclusive);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid && dirty && color && !save.mutation.isPending)
      save.mutation.mutate({ ...draft, name: draft.name.trim(), color });
  };
  return (
    <form
      aria-label={label ? m.settings_edit_named({ name: label.name }) : m.labels_new()}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 p-4"
    >
      <div className="flex items-center gap-2 text-muted-foreground">
        {m.labels_preview()}
        <LabelBadge label={{ name: draft.name.trim() || m.labels_name(), color: color ?? "", description: "" }} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={m.labels_name()}
          hint={m.labels_name_hint()}
          value={draft.name}
          maxLength={LABEL_NAME_MAX}
          autoComplete="off"
          onChange={(event) => set("name", event.target.value)}
        />
        <TextField
          label={m.labels_description()}
          value={draft.description}
          maxLength={LABEL_DESCRIPTION_MAX}
          autoComplete="off"
          onChange={(event) => set("description", event.target.value)}
        />
      </div>
      <ColorField value={draft.color} valid={color !== null} onChange={(value) => set("color", value)} />
      <CheckboxField
        label={m.labels_exclusive()}
        hint={scopeName ? m.labels_exclusive_scope({ scope: scopeName }) : m.labels_exclusive_hint()}
        checked={draft.exclusive}
        onChange={(event) => set("exclusive", event.target.checked)}
      />
      {/* Nur beim Bearbeiten: Beim Anlegen an einer Organisation übergeht Forgejo `is_archived` (gemessen, 17.0.5) */}
      {label ? (
        <CheckboxField
          label={m.labels_archived()}
          hint={m.labels_archived_hint()}
          checked={draft.archived}
          onChange={(event) => set("archived", event.target.checked)}
        />
      ) : null}
      <FormFooter error={save.error}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || !dirty || save.mutation.isPending}>
          {label ? m.settings_save() : m.labels_create()}
        </Button>
      </FormFooter>
    </form>
  );
}

/** Hex-Feld, Farbwähler und Palette; jede Farbe der Palette ist ein Knopf mit ihrem Wert als Namen */
function ColorField({ value, valid, onChange }: { value: string; valid: boolean; onChange: (value: string) => void }) {
  const id = useId();
  const normalized = normalizeColor(value);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 font-medium">{m.labels_color()}</legend>
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label={m.labels_color_hex()}
          error={valid ? null : m.labels_color_invalid()}
          className="w-32 [&_input]:font-code"
          value={value}
          maxLength={7}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="font-medium">
            {m.labels_color_picker()}
          </label>
          <input
            id={id}
            type="color"
            value={normalized ?? "#000000"}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 w-12 cursor-pointer rounded-md border border-border bg-surface p-1"
          />
        </div>
      </div>
      <fieldset aria-label={m.labels_color_presets()} className="flex flex-wrap gap-1.5">
        {LABEL_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-label={preset}
            aria-pressed={normalized === preset}
            onClick={() => onChange(preset)}
            style={{ backgroundColor: preset }}
            className="size-6 rounded-md border border-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:ring-2 aria-pressed:ring-foreground aria-pressed:ring-offset-1 aria-pressed:ring-offset-surface"
          />
        ))}
      </fieldset>
    </fieldset>
  );
}
