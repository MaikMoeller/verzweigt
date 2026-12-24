import { useSuspenseQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { patchBranch } from "~/lib/file-edit.ts";
import { m } from "~/paraglide/messages.js";
import { refsQuery, viewerQuery } from "~/queries/index.ts";
import { Button } from "../ui/button.tsx";
import { TextAreaField, TextField } from "../ui/field.tsx";
import type { CommitTarget } from "./use-file-commit.ts";

/** Commit-Nachricht und wohin: direkt auf den Branch oder auf einen neuen mit Pull Request */
export function CommitFields({
  owner,
  repo,
  branch,
  canPush,
  placeholder,
  submitLabel,
  destructive = false,
  disabled,
  error,
  cancel,
  onCommit,
}: {
  owner: string;
  repo: string;
  branch: string;
  canPush: boolean;
  /** Die Nachricht, die Forgejo ohne eigene nimmt */
  placeholder: string;
  submitLabel: string;
  destructive?: boolean;
  disabled: boolean;
  error: string | null;
  cancel: ReactNode;
  onCommit: (target: CommitTarget) => void;
}) {
  const { data: refs } = useSuspenseQuery(refsQuery({ owner, repo }));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const [message, setMessage] = useState("");
  const [direct, setDirect] = useState(canPush);
  const [name, setName] = useState(() => patchBranch(viewer?.login ?? "patch", refs.branches));
  const hydrated = useHydrated();
  const submit = useRef<HTMLButtonElement>(null);
  // Während des Sendens ist der Knopf gesperrt und verliert den Fokus; nach einem Fehler bekommt er ihn zurück
  useEffect(() => {
    if (error && document.activeElement === document.body) submit.current?.focus();
  }, [error]);
  const group = useId();
  const option = (value: boolean, label: string, enabled: boolean) => (
    <label className="flex items-start gap-2.5">
      <input
        type="radio"
        name={group}
        checked={direct === value}
        disabled={!enabled || !hydrated}
        onChange={() => setDirect(value)}
        className="mt-0.5 size-4 shrink-0 accent-accent"
      />
      <span className={enabled ? undefined : "text-muted-foreground"}>{label}</span>
    </label>
  );
  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4"
      aria-label={m.file_commit()}
    >
      <TextAreaField
        label={m.file_commit_message()}
        value={message}
        placeholder={placeholder}
        maxLength={10_000}
        readOnly={!hydrated}
        onChange={(event) => setMessage(event.target.value)}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{m.file_commit_to()}</legend>
        {option(true, m.file_commit_direct({ branch }), canPush)}
        {canPush ? null : <p className="pl-6.5 text-xs text-muted-foreground">{m.file_commit_protected()}</p>}
        {option(false, m.file_commit_new_branch(), true)}
      </fieldset>
      {direct ? null : (
        <TextField
          label={m.branch_name()}
          value={name}
          required
          maxLength={100}
          readOnly={!hydrated}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setName(event.target.value)}
        />
      )}
      {error ? (
        <p role="alert" className="text-deleted-foreground">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        {cancel}
        <Button
          ref={submit}
          variant={destructive ? "danger" : undefined}
          disabled={disabled || (!direct && name.trim() === "")}
          onClick={() => onCommit({ message, newBranch: direct ? undefined : name.trim() })}
        >
          {submitLabel}
        </Button>
      </div>
    </section>
  );
}
