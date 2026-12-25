import { type FormEvent, type ReactNode, useState } from "react";
import { webhookSchema } from "~/lib/schemas/webhooks.ts";
import {
  eventMode,
  HOOK_CONTENT_TYPES,
  HOOK_EVENT_MODES,
  HOOK_TYPES,
  type HookEvent,
  type HookEventMode,
  type HookScope,
  type HookType,
  hookScopeKey,
  type Webhook,
  type WebhookInput,
} from "~/lib/webhooks.ts";
import { m } from "~/paraglide/messages.js";
import { createWebhook, editWebhook } from "~/server/fns/webhooks.ts";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { Button } from "../ui/button.tsx";
import { CheckboxField, SelectField, TextField } from "../ui/field.tsx";
import { FormFooter } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";
import { EVENT_GROUPS, EVENT_TEXT } from "./webhook-events.ts";

const MODE_TEXT: Record<HookEventMode, () => string> = {
  push: m.hooks_mode_push,
  all: m.hooks_mode_all,
  choose: m.hooks_mode_choose,
};

const TYPE_TEXT: Record<HookType, string> = {
  // i18n-ignore: Produktnamen
  forgejo: "Forgejo",
  gitea: "Gitea",
};

const EMPTY: WebhookInput = {
  url: "",
  contentType: "json",
  mode: "push",
  events: ["push"],
  branchFilter: "",
  active: true,
};

const toInput = (hook: Webhook): WebhookInput => ({
  url: hook.url,
  contentType: hook.contentType,
  mode: eventMode(hook.events),
  events: hook.events,
  branchFilter: hook.branchFilter,
  active: hook.active,
});

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium">{legend}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Anlegen oder Bearbeiten eines Webhooks. Art und Secret gibt es nur beim Anlegen: editHook (routers/api/v1/utils/
 * hook.go) ändert beides nicht.
 */
export function WebhookForm({
  scope,
  hook,
  onClose,
}: {
  scope: HookScope;
  /** null legt einen neuen an */
  hook: Webhook | null;
  onClose: () => void;
}) {
  const initial = hook ? toInput(hook) : EMPTY;
  const [draft, setDraft] = useState(initial);
  const [type, setType] = useState<HookType>("forgejo");
  const [secret, setSecret] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || secret !== "";
  const guard = useDraftGuard(dirty);
  const save = useScopedAction(
    [hookScopeKey(scope)],
    (input: WebhookInput) =>
      hook
        ? editWebhook({ data: { scope, id: hook.id, hook: input } })
        : createWebhook({ data: { scope, type, hook: input, secret } }),
    () => {
      guard.release();
      onClose();
    },
  );
  const set = <K extends keyof WebhookInput>(key: K, value: WebhookInput[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const parsed = webhookSchema.safeParse(draft);
  const valid = parsed.success && (draft.mode !== "choose" || draft.events.length > 0);
  const urlInvalid = draft.url.trim() !== "" && !webhookSchema.shape.url.safeParse(draft.url).success;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && valid && dirty && !save.mutation.isPending) save.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 p-4">
      {hook ? null : <TypeField type={type} setType={setType} />}
      <TextField
        label={m.hooks_url()}
        error={urlInvalid ? m.hooks_url_invalid() : null}
        className="max-w-xl"
        type="url"
        value={draft.url}
        maxLength={2048}
        autoComplete="off"
        onChange={(event) => set("url", event.target.value)}
      />
      <SelectField
        label={m.hooks_content_type()}
        className="max-w-xs"
        value={draft.contentType}
        onChange={(event) => set("contentType", event.target.value as WebhookInput["contentType"])}
      >
        {HOOK_CONTENT_TYPES.map((value) => (
          <option key={value} value={value}>
            {value === "json" ? "application/json" : "application/x-www-form-urlencoded"}
          </option>
        ))}
      </SelectField>
      {hook ? null : (
        <TextField
          label={m.hooks_secret()}
          hint={m.hooks_secret_hint()}
          className="max-w-sm"
          type="password"
          value={secret}
          maxLength={1024}
          autoComplete="new-password"
          onChange={(event) => setSecret(event.target.value)}
        />
      )}
      <TriggerFields draft={draft} set={set} />
      <FormFooter error={save.error}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || !dirty || save.mutation.isPending}>
          {hook ? m.settings_save() : m.hooks_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}

function TypeField({ type, setType }: { type: HookType; setType: (type: HookType) => void }) {
  return (
    <SelectField
      label={m.hooks_type()}
      className="max-w-xs"
      value={type}
      onChange={(event) => setType(event.target.value as HookType)}
    >
      {HOOK_TYPES.map((value) => (
        <option key={value} value={value}>
          {TYPE_TEXT[value]}
        </option>
      ))}
    </SelectField>
  );
}

type SetField = <K extends keyof WebhookInput>(key: K, value: WebhookInput[K]) => void;

/** Wann der Webhook auslöst: Ereignisse, Branch-Filter, aktiv */
function TriggerFields({ draft, set }: { draft: WebhookInput; set: SetField }) {
  const toggle = (event: HookEvent, on: boolean) =>
    set("events", on ? [...draft.events, event] : draft.events.filter((entry) => entry !== event));
  return (
    <>
      <Group legend={m.hooks_events()}>
        {HOOK_EVENT_MODES.map((mode) => (
          <label key={mode} className="flex items-center gap-2.5">
            <input
              type="radio"
              name="hook-mode"
              value={mode}
              checked={draft.mode === mode}
              onChange={() => set("mode", mode)}
              className="size-4 accent-accent"
            />
            {MODE_TEXT[mode]()}
          </label>
        ))}
      </Group>
      {draft.mode === "choose" ? <EventChoice events={draft.events} toggle={toggle} /> : null}
      <TextField
        label={m.hooks_branch_filter()}
        hint={m.hooks_branch_filter_hint()}
        className="max-w-sm [&_input]:font-code"
        value={draft.branchFilter}
        maxLength={1024}
        autoComplete="off"
        onChange={(event) => set("branchFilter", event.target.value)}
      />
      <CheckboxField
        label={m.hooks_active()}
        hint={m.hooks_active_hint()}
        checked={draft.active}
        onChange={(event) => set("active", event.target.checked)}
      />
    </>
  );
}

function EventChoice({ events, toggle }: { events: HookEvent[]; toggle: (event: HookEvent, on: boolean) => void }) {
  return (
    <div className="grid gap-4 border-l-2 border-border pl-4 sm:grid-cols-3">
      {EVENT_GROUPS.map((group) => (
        <Group key={group.key} legend={group.label()}>
          {group.events.map((event) => (
            <CheckboxField
              key={event}
              label={EVENT_TEXT[event]()}
              checked={events.includes(event)}
              onChange={(change) => toggle(event, change.target.checked)}
            />
          ))}
        </Group>
      ))}
    </div>
  );
}
