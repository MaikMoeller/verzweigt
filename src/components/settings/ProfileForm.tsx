import { useState } from "react";
import { accountKey, changedFields, PROFILE_LIMITS, type Profile, type ProfileOptions } from "~/lib/account.ts";
import { profileSchema } from "~/lib/schemas/account.ts";
import { m } from "~/paraglide/messages.js";
import { removeAvatar, saveProfile, setAvatar } from "~/server/fns/account.ts";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { CheckboxField, TextAreaField, TextField } from "../ui/field.tsx";
import { AvatarForm } from "./AvatarForm.tsx";
import { FormSection } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";

/** Name und Avatar stehen auch in der Sitzung (Kopfzeile); beide Schlüssel laden nach dem Speichern neu */
const PROFILE_KEYS = [accountKey("profile"), ["viewer"]] as const;

/**
 * Profil und Privatsphäre in einem Formular, wie die Profilseite in Forgejo; Speichern schickt nur geänderte Felder
 * (PATCH /user/settings). Kommt nach dem Speichern ein neuer Stand, übernimmt der Entwurf ihn.
 */
export function ProfileForm({ profile }: { profile: Profile }) {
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
  const action = useScopedAction(PROFILE_KEYS, (next: Partial<ProfileOptions>) =>
    saveProfile({ data: { changed: next } }),
  );
  const [invalid, setInvalid] = useState(false);
  const set = <K extends keyof ProfileOptions>(field: K, value: ProfileOptions[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const submit = () => {
    const parsed = profileSchema.safeParse(changed);
    setInvalid(!parsed.success);
    if (parsed.success) action.mutation.mutate(parsed.data);
  };
  return (
    <FormSection
      title={m.settings_profile()}
      description={m.profile_text({ login: profile.login })}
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
          maxLength={PROFILE_LIMITS.fullName}
          autoComplete="name"
          onChange={(event) => set("fullName", event.target.value)}
        />
        <TextField
          label={m.profile_pronouns()}
          value={draft.pronouns}
          maxLength={PROFILE_LIMITS.pronouns}
          onChange={(event) => set("pronouns", event.target.value)}
        />
        <TextField
          label={m.settings_website()}
          type="url"
          inputMode="url"
          value={draft.website}
          maxLength={PROFILE_LIMITS.website}
          autoComplete="url"
          error={invalid ? m.settings_website_invalid() : null}
          onChange={(event) => set("website", event.target.value.trim())}
        />
        <TextField
          label={m.profile_location()}
          value={draft.location}
          maxLength={PROFILE_LIMITS.location}
          onChange={(event) => set("location", event.target.value)}
        />
      </div>
      <TextAreaField
        label={m.profile_bio()}
        value={draft.description}
        maxLength={PROFILE_LIMITS.description}
        onChange={(event) => set("description", event.target.value)}
      />
      <PrivacyFields draft={draft} set={set} />
    </FormSection>
  );
}

type SetField = <K extends keyof ProfileOptions>(field: K, value: ProfileOptions[K]) => void;

/** Was Forgejo anderen auf dem Profil verbirgt (hide_email, hide_pronouns, hide_activity) */
function PrivacyFields({ draft, set }: { draft: ProfileOptions; set: SetField }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 font-medium">{m.profile_privacy()}</legend>
      <CheckboxField
        label={m.profile_hide_email()}
        checked={draft.hideEmail}
        onChange={(event) => set("hideEmail", event.target.checked)}
      />
      <CheckboxField
        label={m.profile_hide_pronouns()}
        checked={draft.hidePronouns}
        onChange={(event) => set("hidePronouns", event.target.checked)}
      />
      <CheckboxField
        label={m.profile_hide_activity()}
        hint={m.profile_hide_activity_hint()}
        checked={draft.hideActivity}
        onChange={(event) => set("hideActivity", event.target.checked)}
      />
    </fieldset>
  );
}

/** Avatar der Person; danach lädt auch die Sitzung (Kopfzeile) neu */
export function ProfileAvatar({ profile }: { profile: Profile }) {
  return (
    <AvatarForm
      src={profile.avatar}
      name={profile.login}
      keys={PROFILE_KEYS}
      upload={(image) => setAvatar({ data: { image } })}
      remove={() => removeAvatar()}
    />
  );
}
