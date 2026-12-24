import { m } from "~/paraglide/messages.js";
import { Button } from "../ui/button.tsx";

/** Statt der Schnellfilter, wenn sich Prüfungen und Reviews nicht laden ließen: Ohne sie filtert nichts richtig */
export function SignalsError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2">
      <p className="text-deleted-foreground">{m.pulls_signals_failed()}</p>
      <Button type="button" variant="outline" size="sm" onClick={retry}>
        {m.error_retry()}
      </Button>
    </div>
  );
}
