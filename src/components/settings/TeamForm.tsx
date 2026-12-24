import { type FormEvent, useId, useState } from "react";
import { cn } from "~/lib/cn.ts";
import {
  isExternalUnit,
  TEAM_LIMITS,
  TEAM_UNITS,
  type TeamInput,
  type TeamUnit,
  UNIT_ACCESS,
  type UnitAccess,
} from "~/lib/org.ts";
import { teamInputSchema } from "~/lib/schemas/org.ts";
import { m } from "~/paraglide/messages.js";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { Button } from "../ui/button.tsx";
import { CheckboxField, controlClass, TextField } from "../ui/field.tsx";
import { FormFooter } from "./SettingsPanel.tsx";

export const UNIT_LABEL: Record<TeamUnit, () => string> = {
  "repo.code": m.team_unit_code,
  "repo.issues": m.team_unit_issues,
  "repo.pulls": m.team_unit_pulls,
  "repo.releases": m.team_unit_releases,
  "repo.wiki": m.team_unit_wiki,
  "repo.projects": m.team_unit_projects,
  "repo.packages": m.team_unit_packages,
  "repo.actions": m.team_unit_actions,
  "repo.ext_issues": m.team_unit_ext_issues,
  "repo.ext_wiki": m.team_unit_ext_wiki,
};

export const ACCESS_LABEL: Record<UnitAccess, () => string> = {
  none: m.team_access_none,
  read: m.settings_permission_read,
  write: m.settings_permission_write,
};

/**
 * Anlegen oder Bearbeiten eines Teams wie templates/org/team/new.tmpl: Name, Beschreibung, Admin oder Rechte je
 * Bereich, alle Repos und Repos anlegen. Speichern ist erst mit einer Änderung aktiv; der Entwurf übernimmt einen neuen
 * gespeicherten Stand.
 */
export function TeamForm({
  saved,
  submitLabel,
  pending,
  error,
  done,
  onSubmit,
}: {
  saved: TeamInput;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  done: boolean;
  onSubmit: (input: TeamInput) => void;
}) {
  const savedKey = JSON.stringify(saved);
  const [base, setBase] = useState(savedKey);
  const [draft, setDraft] = useState(saved);
  if (base !== savedKey) {
    setBase(savedKey);
    setDraft(saved);
  }
  const dirty = JSON.stringify(draft) !== savedKey;
  // Nicht während des Speicherns: danach geht es zur Seite des Teams (neu oder umbenannt), der Entwurf ist gesichert
  useDraftGuard(dirty && !pending);
  const [invalid, setInvalid] = useState(false);
  const set = <K extends keyof TeamInput>(field: K, value: TeamInput[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || pending) return;
    const parsed = teamInputSchema.safeParse(draft);
    setInvalid(!parsed.success);
    if (parsed.success) onSubmit(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={m.team_name()}
          value={draft.name}
          maxLength={TEAM_LIMITS.name}
          autoComplete="off"
          error={invalid ? m.settings_name_invalid() : null}
          onChange={(event) => set("name", event.target.value)}
        />
        <TextField
          label={m.settings_description()}
          value={draft.description}
          maxLength={TEAM_LIMITS.description}
          onChange={(event) => set("description", event.target.value)}
        />
      </div>
      <AccessFields draft={draft} set={set} />
      <CheckboxField
        label={m.team_all_repos()}
        hint={m.team_all_repos_hint()}
        checked={draft.allRepos}
        onChange={(event) => set("allRepos", event.target.checked)}
      />
      <CheckboxField
        label={m.team_create_repos()}
        checked={draft.canCreateRepos}
        onChange={(event) => set("canCreateRepos", event.target.checked)}
      />
      <FormFooter error={error} done={done && !dirty}>
        <Button type="submit" disabled={!dirty || pending}>
          {submitLabel}
        </Button>
      </FormFooter>
    </form>
  );
}

type SetField = <K extends keyof TeamInput>(field: K, value: TeamInput[K]) => void;

/** Admin auf allem oder Rechte je Bereich; die externen Bereiche kennen nur Lesen */
function AccessFields({ draft, set }: { draft: TeamInput; set: SetField }) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium">{m.team_access()}</legend>
      {[false, true].map((admin) => (
        <label key={String(admin)} className="flex items-start gap-2.5">
          <input
            type="radio"
            name={name}
            checked={draft.admin === admin}
            onChange={() => set("admin", admin)}
            className="mt-0.5 size-4 accent-accent"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{admin ? m.team_access_admin() : m.team_access_units()}</span>
            <span className="text-xs text-muted-foreground">
              {admin ? m.team_access_admin_hint() : m.team_access_units_hint()}
            </span>
          </span>
        </label>
      ))}
      {draft.admin ? null : (
        <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {TEAM_UNITS.map((unit) => (
            <div key={unit} className="flex items-center justify-between gap-3">
              <span aria-hidden="true">{UNIT_LABEL[unit]()}</span>
              <select
                aria-label={UNIT_LABEL[unit]()}
                value={draft.units[unit]}
                onChange={(event) => set("units", { ...draft.units, [unit]: event.target.value as UnitAccess })}
                className={cn(controlClass, "h-8 w-28 px-2")}
              >
                {UNIT_ACCESS.filter((access) => !(isExternalUnit(unit) && access === "write")).map((access) => (
                  <option key={access} value={access}>
                    {ACCESS_LABEL[access]()}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}
