import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import type { Draft } from "~/lib/review-drafts.ts";
import { m } from "~/paraglide/messages.js";
import { REVIEW_EVENTS, submitReview } from "~/server/fns/pull-actions.ts";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { invalidateIssueLists } from "../issue/use-issue-action.ts";
import { MarkdownEditor } from "../MarkdownEditor.tsx";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog.tsx";

type ReviewEvent = (typeof REVIEW_EVENTS)[number];

const EVENT_LABEL: Record<ReviewEvent, { title: () => string; text: () => string }> = {
  COMMENT: { title: m.review_event_comment, text: m.review_event_comment_text },
  APPROVED: { title: m.review_event_approve, text: m.review_event_approve_text },
  REQUEST_CHANGES: { title: m.review_event_request_changes, text: m.review_event_request_changes_text },
};

/** Radix hört Esc vor dem Textfeld: Sind dort Vorschläge offen (useMentions), schließt es nur sie */
const keepForSuggestions = (event: KeyboardEvent) => {
  if (document.activeElement?.hasAttribute("aria-activedescendant")) event.preventDefault();
};

/**
 * Review absenden: Text, Art und die gesammelten Zeilenkommentare in einem Aufruf. Zustimmen oder Änderungen
 * anfordern darf nicht, wer den Pull Request eröffnet hat (preparePullReviewType in pull_review.go); Änderungen
 * anfordern braucht einen Text, ein Kommentar Text oder Zeilenkommentare.
 */
export function ReviewDialog({
  owner,
  repo,
  number,
  headSha,
  isAuthor,
  drafts,
  onSubmitted,
  requested = null,
  onRequestSeen,
}: {
  owner: string;
  repo: string;
  number: number;
  headSha: string;
  isAuthor: boolean;
  drafts: Draft[];
  onSubmitted: () => void;
  /** Von außen angefordert (Knopf „Zustimmen“ mit Entwürfen): Dialog öffnen und diese Art vorwählen */
  requested?: ReviewEvent | null;
  onRequestSeen?: () => void;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [event, setEvent] = useState<ReviewEvent>("COMMENT");
  useDraftGuard(body.trim() !== "");
  const groupName = useId();
  const events = isAuthor ? (["COMMENT"] as const) : REVIEW_EVENTS;
  useEffect(() => {
    if (requested === null) return;
    if (!isAuthor || requested === "COMMENT") setEvent(requested);
    setOpen(true);
    onRequestSeen?.();
  }, [requested, isAuthor, onRequestSeen]);
  const submit = useMutation({
    mutationFn: () =>
      submitReview({
        data: {
          owner,
          repo,
          number,
          event,
          body,
          commitId: headSha,
          comments: drafts.map(({ path, side, line, body: text }) => ({ path, side, line, body: text })),
        },
      }),
    onSuccess: async () => {
      onSubmitted();
      setBody("");
      setOpen(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["pull", owner, repo, number] }),
        invalidateIssueLists(client, owner, repo),
      ]);
    },
  });
  const ready =
    event === "APPROVED" ||
    (event === "REQUEST_CHANGES" ? body.trim() !== "" : body.trim() !== "" || drafts.length > 0);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" onClick={() => setOpen(true)}>
        {m.review_submit_open()}
        {drafts.length > 0 ? (
          <span className="rounded-full bg-background/20 px-1.5 text-xs">{drafts.length}</span>
        ) : null}
      </Button>
      <DialogContent onEscapeKeyDown={keepForSuggestions}>
        <form
          className="flex flex-col gap-4 p-5"
          onSubmit={(formEvent) => {
            formEvent.preventDefault();
            if (ready && !submit.isPending) submit.mutate();
          }}
        >
          <div className="flex flex-col gap-1">
            <DialogTitle className="text-base font-semibold">{m.review_submit_title()}</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {m.review_submit_drafts({ count: drafts.length })}
            </DialogDescription>
          </div>
          <MarkdownEditor
            owner={owner}
            repo={repo}
            value={body}
            onChange={setBody}
            label={m.review_body()}
            placeholder={m.review_body_placeholder()}
          />
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{m.review_event()}</legend>
            {events.map((option) => (
              <label key={option} className="flex items-start gap-2">
                <input
                  type="radio"
                  name={groupName}
                  value={option}
                  checked={event === option}
                  onChange={() => setEvent(option)}
                  className="mt-1 accent-accent"
                />
                <span className="flex flex-col">
                  <span className="font-medium">{EVENT_LABEL[option].title()}</span>
                  <span className="text-xs text-muted-foreground">{EVENT_LABEL[option].text()}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {submit.isError ? (
            <p role="alert" className="text-deleted-foreground">
              {mutationErrorText(submit.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {m.action_cancel()}
            </Button>
            <Button type="submit" disabled={!ready || submit.isPending}>
              {m.review_submit()}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
