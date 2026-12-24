import { Link, useHydrated } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  defaultMessage,
  type FileResult,
  filePath,
  type LineEnding,
  PATH_MAX_LENGTH,
  SAVE_MAX_LENGTH,
} from "~/lib/file-edit.ts";
import { joinSplat } from "~/lib/paths.ts";
import { m } from "~/paraglide/messages.js";
import { createFile, updateFile } from "~/server/fns/file-edit.ts";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { MarkdownEditor } from "../MarkdownEditor.tsx";
import { buttonVariants } from "../ui/button.tsx";
import { controlClass, TextField } from "../ui/field.tsx";
import { CommitFields } from "./CommitFields.tsx";
import { type CommitTarget, useFileCommit } from "./use-file-commit.ts";

const MARKDOWN = /\.(md|markdown|mdown|mkd)$/i;

/** Eine Datei bearbeiten (mit `file`) oder neu anlegen; der Pfad lässt sich ändern, Markdown hat eine Vorschau */
export function FileEditor({
  owner,
  repo,
  branch,
  canPush,
  dir,
  file,
}: {
  owner: string;
  repo: string;
  branch: string;
  canPush: boolean;
  /** Ordner einer neuen Datei */
  dir: string;
  file?: { path: string; sha: string; text: string; eol: LineEnding };
}) {
  const initialPath = file?.path ?? (dir ? `${dir}/` : "");
  // Das Textfeld kennt nur \n; beim Speichern stellt withLineEnding die Zeilenenden der Datei wieder her
  const [initialText] = useState(() => (file?.text ?? "").replaceAll("\r\n", "\n"));
  const [path, setPath] = useState(initialPath);
  const [text, setText] = useState(initialText);
  const changed = path !== initialPath || text !== initialText;
  const guard = useDraftGuard(changed);
  const target = filePath(path, file?.path);
  // Was jemand vor der Hydration tippt, überschriebe React wieder
  const readOnly = !useHydrated();
  const save = async ({ message, newBranch }: CommitTarget): Promise<FileResult> => {
    if (text.length > SAVE_MAX_LENGTH) return { ok: false, reason: "large" };
    const data = { owner, repo, branch, newBranch, message, path, text, eol: file?.eol ?? ("lf" as const) };
    return file ? updateFile({ data: { ...data, from: file.path, sha: file.sha } }) : createFile({ data });
  };
  const { commit, pending, error } = useFileCommit({ owner, repo, branch }, save, guard);
  const pathField = useRef<HTMLInputElement>(null);
  // Neue Datei: Der Name kommt hinter den vorbelegten Ordner, der Cursor stünde sonst davor
  useEffect(() => {
    if (!file) pathField.current?.setSelectionRange(initialPath.length, initialPath.length);
  }, [file, initialPath]);
  const splat = joinSplat(branch, file?.path ?? dir);
  return (
    <>
      <TextField
        ref={pathField}
        label={m.file_path()}
        value={path}
        error={path !== initialPath && target === null && !path.endsWith("/") ? m.file_failed_path() : null}
        autoFocus={!file}
        autoComplete="off"
        spellCheck={false}
        readOnly={readOnly}
        maxLength={PATH_MAX_LENGTH}
        onChange={(event) => setPath(event.target.value)}
      />
      {MARKDOWN.test(path) ? (
        <MarkdownEditor
          owner={owner}
          repo={repo}
          value={text}
          onChange={setText}
          label={m.file_content()}
          context={{ ref: branch, path: target ?? path }}
          large
          readOnly={readOnly}
        />
      ) : (
        <textarea
          aria-label={m.file_content()}
          value={text}
          readOnly={readOnly}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          wrap="off"
          onChange={(event) => setText(event.target.value)}
          className={`${controlClass} min-h-[55vh] resize-y rounded-xl py-2.5 font-mono text-[13px]`}
        />
      )}
      <CommitFields
        owner={owner}
        repo={repo}
        branch={branch}
        canPush={canPush}
        placeholder={defaultMessage(file ? "Update" : "Add", target ?? "")}
        submitLabel={m.file_commit()}
        disabled={pending || target === null || (file !== undefined && !changed)}
        error={error}
        cancel={
          <Link
            to={file ? "/$owner/$repo/blob/$" : "/$owner/$repo/tree/$"}
            params={{ owner, repo, _splat: splat }}
            className={buttonVariants({ variant: "outline" })}
          >
            {m.action_cancel()}
          </Link>
        }
        onCommit={commit}
      />
    </>
  );
}
