import { Paperclip } from "lucide-react";
import { useRef } from "react";
import { cn } from "~/lib/cn.ts";
import { m } from "~/paraglide/messages.js";
import { Button } from "./ui/button.tsx";

/** Leiste unter dem Editor: Dateien auswählen, was gerade lädt und was nicht ging */
export function AttachBar({
  uploading,
  errors,
  onFiles,
}: {
  uploading: string | null;
  /** Je abgelehnter Datei Name und Grund */
  errors: string[];
  /** Ohne kein Knopf, etwa in der Vorschau */
  onFiles?: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-subtle px-1.5 py-1 text-[13px] text-muted-foreground">
      {onFiles ? (
        <Button variant="ghost" size="sm" onClick={() => input.current?.click()}>
          <Paperclip aria-hidden="true" />
          {m.attachment_add()}
        </Button>
      ) : null}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          onFiles?.([...(event.target.files ?? [])]);
          // Dieselbe Datei soll sich noch einmal wählen lassen
          event.target.value = "";
        }}
      />
      <span role="status" className={cn("min-w-0 flex-1 truncate", !onFiles && "px-2.5")}>
        {uploading ? m.attachment_uploading({ name: uploading }) : ""}
      </span>
      {errors.length > 0 ? (
        <div role="alert" className="w-full px-2.5 pb-1 text-deleted-foreground">
          {errors.map((error, index) => (
            // Dieselbe Datei kann zweimal scheitern, und die Liste wächst nur
            <p key={index} className="wrap-anywhere">
              {error}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
