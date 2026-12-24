import { Check, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/cn.ts";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover.tsx";

/** Bausteine der Seitenleiste von Issue und Pull Request: Abschnitt, leerer Zustand, Auswahl hinter einem Zahnrad */

export function Section({ title, picker, children }: { title: string; picker?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-b border-border-subtle pb-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
        {picker}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

/** Meldung zu einem fehlgeschlagenen Schreibvorgang, in seinem Abschnitt */
export function SectionError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-deleted-foreground">
      {children}
    </p>
  );
}

/** Zahnrad eines Abschnitts mit dem, was sich dahinter einstellen lässt; ohne `open` steuert es sich selbst */
export function SettingsPopover({
  label,
  open,
  onOpenChange,
  className,
  children,
}: {
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label={label}
        title={label}
        className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4"
      >
        <Settings2 aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label} className={cn("w-64", className)}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** Auswahl hinter einem Zahnrad; `onOpenChange` meldet das Öffnen, etwa um die Einträge erst dann zu laden */
export function Picker({
  label,
  onOpenChange,
  children,
}: {
  label: string;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <SettingsPopover label={label} onOpenChange={onOpenChange} className="p-1">
      <fieldset aria-label={label} className="m-0 flex max-h-72 min-w-0 flex-col overflow-y-auto border-0 p-0">
        {children}
      </fieldset>
    </SettingsPopover>
  );
}

export function Option({
  checked,
  disabled,
  onSelect,
  children,
}: {
  checked: boolean;
  disabled: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      // Nicht `disabled`: Damit verlöre der Knopf beim Speichern den Fokus, und die nächste Wahl finge von vorn an
      aria-disabled={disabled}
      onClick={disabled ? undefined : onSelect}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted aria-disabled:opacity-50"
    >
      <Check aria-hidden="true" className={cn("size-4 shrink-0", checked ? "opacity-100" : "opacity-0")} />
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}
