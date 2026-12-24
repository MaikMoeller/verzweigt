import { type FormEvent, useState } from "react";
import { dueFromApi, isDueDay } from "~/lib/due-date.ts";
import { MILESTONE_TITLE_MAX, type MilestoneInput, milestoneKeys } from "~/lib/milestones.ts";
import type { Milestone } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { createMilestone, editMilestone } from "~/server/fns/milestones.ts";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { FormFooter } from "../settings/SettingsPanel.tsx";
import { useScopedAction } from "../settings/use-settings-action.ts";
import { Button } from "../ui/button.tsx";
import { TextAreaField, TextField } from "../ui/field.tsx";

type RepoKey = { owner: string; repo: string };

const toInput = (milestone: Milestone | null): MilestoneInput => ({
  title: milestone?.title ?? "",
  description: milestone?.description ?? "",
  due: dueFromApi(milestone?.dueOn ?? ""),
});

/** Anlegen (`milestone` null) oder Bearbeiten eines Meilensteins, in der Liste */
export function MilestoneForm({
  repoKey,
  milestone,
  onClose,
}: {
  repoKey: RepoKey;
  milestone: Milestone | null;
  onClose: () => void;
}) {
  const [initial] = useState(() => toInput(milestone));
  const [draft, setDraft] = useState(initial);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const guard = useDraftGuard(dirty);
  const save = useScopedAction(
    milestoneKeys(repoKey),
    ({ due, ...input }: MilestoneInput) =>
      milestone
        ? editMilestone({
            data: { ...repoKey, id: milestone.id, milestone: { ...input, ...(due === initial.due ? {} : { due }) } },
          })
        : createMilestone({ data: { ...repoKey, milestone: { ...input, due } } }),
    () => {
      guard.release();
      onClose();
    },
  );
  const valid = draft.title.trim() !== "" && (draft.due === "" || isDueDay(draft.due));
  const set = (change: Partial<MilestoneInput>) => setDraft((current) => ({ ...current, ...change }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid && dirty && !save.mutation.isPending) save.mutation.mutate(draft);
  };
  return (
    <form
      aria-label={milestone ? m.settings_edit_named({ name: milestone.title }) : m.milestone_new()}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 p-4"
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <TextField
          label={m.milestone_title_label()}
          value={draft.title}
          maxLength={MILESTONE_TITLE_MAX}
          autoComplete="off"
          onChange={(event) => set({ title: event.target.value })}
        />
        <TextField
          label={m.milestone_due_label()}
          hint={m.milestone_due_hint()}
          type="date"
          max="9998-12-31"
          value={draft.due}
          onChange={(event) => set({ due: event.target.value })}
        />
      </div>
      <TextAreaField
        label={m.milestone_description()}
        value={draft.description}
        onChange={(event) => set({ description: event.target.value })}
      />
      <FormFooter error={save.error}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || !dirty || save.mutation.isPending}>
          {milestone ? m.settings_save() : m.milestone_create()}
        </Button>
      </FormFooter>
    </form>
  );
}
