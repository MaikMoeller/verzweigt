import { useState } from "react";
import { changedFields } from "~/lib/account.ts";
import {
  ORG_LIMITS,
  ORG_VISIBILITIES,
  type OrgOptions,
  type OrgProfile,
  type OrgVisibility,
  orgKey,
} from "~/lib/org.ts";
import { orgOptionsSchema } from "~/lib/schemas/org.ts";
import { m } from "~/paraglide/messages.js";
import { removeOrgAvatar, saveOrgProfile, setOrgAvatar } from "~/server/fns/org.ts";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { CheckboxField, SelectField, TextAreaField, TextField } from "../ui/field.tsx";
import { AvatarForm } from "./AvatarForm.tsx";
import { FormSection } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";

const VISIBILITY_LABEL: Record<OrgVisibility, () => string> = {
  public: m.org_visibility_public,
  limited: m.org_visibility_limited,
  private: m.org_visibility_private,
};

/** Name, Avatar und Beschreibung stehen auch auf der Seite der Organisation (ownerQuery); sie lädt mit neu */
const keysOf = (org: string) => [orgKey(org, "profile"), ["owner", org]] as const;

/**
 * Profil der Organisation wie /org/{org}/settings in Forgejo, über PATCH /orgs/{org} (Edit in
 * routers/api/v1/org/org.go); Speichern schickt nur geänderte Felder. Umbenennen und Löschen stehen in der
 * Gefahrenzone (OrgDangerZone).
 */
export function OrgProfileForm({ profile }: { profile: OrgProfile }) {
  const savedKey = JSON.stringify(profile.options);
  const [base, setBase] = useState(savedKey);
  const [draft, setDraft] = useState(profile.options);
  if (base !== savedKey) {
    setBase(savedKey);
    setDraft(profile.options);
  }
  const changed = changedFields(profile.options, draft);
  const dirty = Object.keys(changed).length > 0;
  useDraftGuard(dirty);
  const action = useScopedAction(keysOf(profile.login), (next: Partial<OrgOptions>) =>
    saveOrgProfile({ data: { org: profile.login, changed: next } }),
  );
  const [invalid, setInvalid] = useState<{ email: boolean; website: boolean }>({ email: false, website: false });
  const set = <K extends keyof OrgOptions>(field: K, value: OrgOptions[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const submit = () => {
    const parsed = orgOptionsSchema.safeParse(changed);
    const fields = new Set(parsed.error?.issues.map((issue) => issue.path[0]));
    setInvalid({ email: fields.has("email"), website: fields.has("website") });
    if (parsed.success) action.mutation.mutate(parsed.data);
  };
  return (
    <FormSection
      title={m.settings_profile()}
      description={m.org_profile_text({ login: profile.login })}
      onSubmit={submit}
      dirty={dirty}
      pending={action.mutation.isPending}
      error={action.error}
      done={action.done}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={m.profile_full_name()}
          value={draft.fullName}
          maxLength={ORG_LIMITS.fullName}
          onChange={(event) => set("fullName", event.target.value)}
        />
        <TextField
          label={m.org_email()}
          type="email"
          value={draft.email}
          maxLength={ORG_LIMITS.email}
          error={invalid.email ? m.org_email_invalid() : null}
          onChange={(event) => set("email", event.target.value.trim())}
        />
        <TextField
          label={m.settings_website()}
          type="url"
          inputMode="url"
          value={draft.website}
          maxLength={ORG_LIMITS.website}
          error={invalid.website ? m.settings_website_invalid() : null}
          onChange={(event) => set("website", event.target.value.trim())}
        />
        <TextField
          label={m.profile_location()}
          value={draft.location}
          maxLength={ORG_LIMITS.location}
          onChange={(event) => set("location", event.target.value)}
        />
      </div>
      <TextAreaField
        label={m.settings_description()}
        value={draft.description}
        maxLength={ORG_LIMITS.description}
        onChange={(event) => set("description", event.target.value)}
      />
      <SelectField
        label={m.org_visibility()}
        hint={m.org_visibility_hint()}
        className="max-w-xs"
        value={draft.visibility}
        onChange={(event) => set("visibility", event.target.value as OrgVisibility)}
      >
        {ORG_VISIBILITIES.map((visibility) => (
          <option key={visibility} value={visibility}>
            {VISIBILITY_LABEL[visibility]()}
          </option>
        ))}
      </SelectField>
      <CheckboxField
        label={m.org_repo_admin_teams()}
        checked={draft.repoAdminChangeTeamAccess}
        onChange={(event) => set("repoAdminChangeTeamAccess", event.target.checked)}
      />
    </FormSection>
  );
}

export function OrgAvatar({ profile }: { profile: OrgProfile }) {
  const org = profile.login;
  return (
    <AvatarForm
      src={profile.avatar}
      name={org}
      square
      keys={keysOf(org)}
      upload={(image) => setOrgAvatar({ data: { org, image } })}
      remove={() => removeOrgAvatar({ data: { org } })}
    />
  );
}
