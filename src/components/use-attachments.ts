import { type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  attachmentMarkdown,
  type FieldState,
  insertLine,
  issueUploadPath,
  replacePlaceholder,
  type UploadTarget,
  uploadPlaceholder,
} from "~/lib/attachments.ts";
import type { AssetFailure, UploadResult } from "~/lib/release-types.ts";
import { m } from "~/paraglide/messages.js";

const FAILURE_TEXT: Record<AssetFailure, () => string> = {
  too_large: m.asset_failed_too_large,
  length_required: m.asset_failed_unknown,
  name_invalid: m.asset_failed_name,
  type_forbidden: m.attachment_failed_type,
  quota: m.asset_failed_quota,
  disabled: m.asset_failed_disabled,
  forbidden: m.action_error_forbidden,
  not_found: m.action_error_not_found,
  unknown: m.asset_failed_unknown,
};

async function upload(url: string, file: File, signal: AbortSignal | undefined): Promise<UploadResult> {
  try {
    const headers = { "content-type": "application/octet-stream" };
    return (await (await fetch(url, { method: "POST", headers, body: file, signal })).json()) as UploadResult;
  } catch {
    return { ok: false, reason: "unknown" };
  }
}

const placeholderFor = (name: string) => uploadPlaceholder(m.attachment_uploading({ name }));

/**
 * Lädt Dateien nacheinander über Verzweigt hoch. Am Cursor steht gleich ein Platzhalter, den am Ende das Markdown
 * ersetzt; wer weitertippt, behält Cursor und Text. Schließt der Editor, bricht der Hook die Uploads ab.
 * `onDone` bekommt den Text, sobald nichts mehr lädt.
 */
export function useAttachments({
  owner,
  repo,
  target,
  value,
  onChange,
  field,
  onDone,
}: {
  owner: string;
  repo: string;
  target: UploadTarget | undefined;
  value: string;
  onChange: (value: string) => void;
  field: RefObject<HTMLTextAreaElement | null>;
  onDone: (text: string) => void;
}) {
  const [pending, setPending] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const latest = useRef({ value, onChange, onDone });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    // Von außen geleert, also abgeschickt: Die Fehler gehören nicht zum nächsten Text
    if (value === "" && latest.current.value !== "") setErrors([]);
    latest.current = { value, onChange, onDone };
  }, [value, onChange, onDone]);
  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    return () => controller.abort();
  }, []);

  const change = (edit: (state: FieldState) => FieldState) => {
    const textarea = field.current;
    const text = latest.current.value;
    const next = edit({
      text,
      start: textarea?.selectionStart ?? text.length,
      end: textarea?.selectionEnd ?? text.length,
    });
    latest.current.value = next.text;
    // Sofort zeichnen: React setzt den Cursor sonst ans Ende, bis er wieder an seiner Stelle steht
    flushSync(() => latest.current.onChange(next.text));
    textarea?.setSelectionRange(next.start, next.end);
  };

  const uploadOne = async (file: File, { number, maxBytes }: UploadTarget) => {
    const signal = abort.current?.signal;
    if (signal?.aborted) return;
    const result: UploadResult =
      file.size > maxBytes
        ? { ok: false, reason: "too_large" }
        : await upload(issueUploadPath(owner, repo, number, file.name), file, signal);
    // Ist der Editor inzwischen zu, würde das Einfügen den alten Entwurf wieder öffnen
    if (signal?.aborted) return;
    const markdown = result.ok ? attachmentMarkdown(file.name, result.uuid) : "";
    change((state) => replacePlaceholder(state, placeholderFor(file.name), markdown));
    if (!result.ok) {
      const message = m.attachment_failed({ name: file.name, reason: FAILURE_TEXT[result.reason]() });
      setErrors((current) => [...current, message]);
    }
    setPending((current) => current.slice(1));
    waiting.current -= 1;
    if (waiting.current === 0) latest.current.onDone(latest.current.value);
  };

  const attach = (files: File[]) => {
    if (!target || files.length === 0) return;
    if (waiting.current === 0) setErrors([]);
    waiting.current += files.length;
    setPending((current) => [...current, ...files.map((file) => file.name)]);
    change((state) => insertLine(state, files.map((file) => placeholderFor(file.name)).join("\n")));
    queue.current = files.reduce((before, file) => before.then(() => uploadOne(file, target)), queue.current);
  };
  return { attach, uploading: pending[0] ?? null, errors };
}
