import { Lock, LockOpen, Pin, PinOff } from "lucide-react";
import { type FormEvent, useState } from "react";
import { isLockReason, LOCK_REASONS, type LockReason } from "~/lib/issue-state.ts";
import type { Issue } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { setIssueLock, setIssuePin } from "~/server/fns/issue-state.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { Button, type ButtonProps } from "../ui/button.tsx";
import { SelectField } from "../ui/field.tsx";
import { lockReasonText } from "./lock-reasons.ts";
import { Section, SectionError } from "./SidebarParts.tsx";
import { type IssueKey, useIssueAction } from "./use-issue-action.ts";

/** Anpinnen und Sperren in der Seitenleiste; sperren lassen sich auch Pull Requests */
export function ManageSection({ issueKey, issue, canPin }: { issueKey: IssueKey; issue: Issue; canPin: boolean }) {
  return (
    <Section title={m.issue_sidebar_manage()}>
      <div className="flex flex-col gap-2">
        {canPin && !issue.isPull ? <PinButton issueKey={issueKey} pinned={issue.pinned} /> : null}
        <LockControl issueKey={issueKey} locked={issue.locked} />
      </div>
    </Section>
  );
}

/** Knopf, der beim Speichern den Fokus behält; `disabled` nähme ihn weg */
function StateButton({ pending, onClick, ...props }: ButtonProps & { pending: boolean }) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-disabled={pending}
      className="aria-disabled:opacity-50"
      onClick={pending ? undefined : onClick}
      {...props}
    />
  );
}

function PinButton({ issueKey, pinned }: { issueKey: IssueKey; pinned: boolean }) {
  const pin = useIssueAction(issueKey, (next: boolean) => setIssuePin({ data: { ...issueKey, pinned: next } }));
  const refused = !pinned && pin.data && !pin.data.ok ? m.issue_pin_limit() : null;
  const error = pin.error ? mutationErrorText(pin.error) : refused;
  return (
    <>
      <StateButton pending={pin.isPending} onClick={() => pin.mutate(!pinned)}>
        {pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
        {pinned ? m.issue_unpin() : m.issue_pin()}
      </StateButton>
      {error ? <SectionError>{error}</SectionError> : null}
    </>
  );
}

function LockControl({ issueKey, locked }: { issueKey: IssueKey; locked: boolean }) {
  const [asking, setAsking] = useState(false);
  // Nach dem Formular steht der Knopf neu da und bekommt den Fokus zurück, beim ersten Anzeigen nicht
  const [asked, setAsked] = useState(false);
  const close = () => {
    setAsked(true);
    setAsking(false);
  };
  const lock = useIssueAction(issueKey, (reason: LockReason | null) => setIssueLock({ data: { ...issueKey, reason } }));
  return (
    <>
      {asking && !locked ? (
        <LockForm
          disabled={lock.isPending}
          onLock={(reason) => lock.mutate(reason, { onSuccess: close })}
          onCancel={close}
        />
      ) : (
        <StateButton
          pending={lock.isPending}
          autoFocus={asked}
          onClick={() => (locked ? lock.mutate(null) : setAsking(true))}
        >
          {locked ? <LockOpen aria-hidden="true" /> : <Lock aria-hidden="true" />}
          {locked ? m.issue_unlock() : m.issue_lock()}
        </StateButton>
      )}
      {lock.error ? <SectionError>{mutationErrorText(lock.error)}</SectionError> : null}
    </>
  );
}

/** Fragt nach dem Grund; Forgejo verlangt einen und zeigt ihn in der Timeline */
function LockForm({
  disabled,
  onLock,
  onCancel,
}: {
  disabled: boolean;
  onLock: (reason: LockReason) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<LockReason>("Resolved");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!disabled) onLock(reason);
  };
  return (
    <form aria-label={m.issue_lock()} onSubmit={submit} className="flex flex-col gap-3">
      <SelectField
        label={m.issue_lock_reason()}
        hint={m.issue_lock_hint()}
        value={reason}
        autoFocus
        onChange={(event) => isLockReason(event.target.value) && setReason(event.target.value)}
      >
        {LOCK_REASONS.map((value) => (
          <option key={value} value={value}>
            {lockReasonText(value)}
          </option>
        ))}
      </SelectField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          {m.action_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={disabled}>
          {m.issue_lock_confirm()}
        </Button>
      </div>
    </form>
  );
}
