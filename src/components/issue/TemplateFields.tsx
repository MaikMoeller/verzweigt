import { type ReactNode, useId } from "react";
import { cn } from "~/lib/cn.ts";
import {
  type FieldProblem,
  type FieldValue,
  type FieldValues,
  fieldProblem,
  fieldValue,
  type TemplateField,
} from "~/lib/issue-templates.ts";
import { m } from "~/paraglide/messages.js";
import { Markdown } from "../Markdown.tsx";
import { controlClass } from "../ui/field.tsx";

type AnswerField = Exclude<TemplateField, { type: "markdown" }>;

const PROBLEM_TEXT: Record<FieldProblem, () => string> = {
  required: m.issue_field_required,
  number: m.issue_field_number,
  pattern: m.issue_field_pattern,
};

const toggled = (chosen: number[], index: number, on: boolean) =>
  on ? [...chosen, index] : chosen.filter((other) => other !== index);

/** Felder einer Formular-Vorlage; `checked` zeigt, was fehlt, erst nach dem ersten Abschicken */
export function TemplateFields({
  fields,
  values,
  checked,
  onChange,
}: {
  fields: TemplateField[];
  values: FieldValues;
  checked: boolean;
  onChange: (id: string, value: FieldValue) => void;
}) {
  return fields
    .filter((field) => field.inForm)
    .map((field) => {
      if (field.type === "markdown") return <Markdown key={field.id} html={field.html} />;
      const value = fieldValue(values, field.id);
      const problem = checked ? fieldProblem(field, value) : null;
      const props = {
        problem: problem ? PROBLEM_TEXT[problem]() : null,
        value,
        onChange: (next: FieldValue) => onChange(field.id, next),
      };
      const choices = field.type === "checkboxes" || (field.type === "dropdown" && field.multiple);
      return choices ? (
        <ChoiceField key={field.id} field={field} {...props} />
      ) : (
        <TextOrSelect key={field.id} field={field} {...props} />
      );
    });
}

type FieldProps = {
  field: AnswerField;
  value: FieldValue;
  problem: string | null;
  onChange: (value: FieldValue) => void;
};

/** Stern für Pflichtfelder; vorgelesen wird stattdessen `aria-required` */
const Required = () => (
  <span aria-hidden="true" className="ml-1 text-deleted-foreground">
    *
  </span>
);

function Notes({ id, hint, problem }: { id: string; hint: string; problem: string | null }) {
  return (
    <>
      {hint ? (
        <div id={`${id}-hint`}>
          <Markdown html={hint} className="text-muted-foreground" />
        </div>
      ) : null}
      {problem ? (
        <p id={`${id}-problem`} className="text-xs text-deleted-foreground">
          {problem}
        </p>
      ) : null}
    </>
  );
}

const describedBy = (id: string, hint: string, problem: string | null) =>
  [hint ? `${id}-hint` : "", problem ? `${id}-problem` : ""].filter(Boolean).join(" ") || undefined;

/** Eingabe, Textfeld oder einfache Auswahl */
function TextOrSelect({ field, value, problem, onChange }: FieldProps) {
  const id = useId();
  const common = {
    id,
    "aria-describedby": describedBy(id, field.hint, problem),
    "aria-invalid": problem ? true : undefined,
    "aria-required": field.required || undefined,
  };
  const setText = (event: { target: { value: string } }) => onChange({ ...value, text: event.target.value });
  const control = (): ReactNode => {
    if (field.type === "textarea")
      return (
        <textarea
          {...common}
          value={value.text}
          placeholder={field.placeholder}
          onChange={setText}
          className={cn(controlClass, "min-h-28 py-2", field.render && "font-mono")}
        />
      );
    if (field.type === "dropdown")
      return (
        <select
          {...common}
          value={value.chosen[0] ?? ""}
          onChange={(event) =>
            onChange({ ...value, chosen: event.target.value === "" ? [] : [Number(event.target.value)] })
          }
          className={cn(controlClass, "h-9 px-2")}
        >
          <option value="">{m.issue_field_none()}</option>
          {field.options.map((option, index) => (
            <option key={index} value={index}>
              {option}
            </option>
          ))}
        </select>
      );
    return (
      <input
        {...common}
        inputMode={field.type === "input" && field.numeric ? "decimal" : undefined}
        value={value.text}
        placeholder={field.type === "input" ? field.placeholder : undefined}
        onChange={setText}
        className={cn(controlClass, "h-9")}
      />
    );
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {field.label}
        {field.required ? <Required /> : null}
      </label>
      {control()}
      <Notes id={id} hint={field.hint} problem={problem} />
    </div>
  );
}

/** Kästchen oder Auswahl mit mehreren Antworten */
function ChoiceField({ field, value, problem, onChange }: FieldProps) {
  const id = useId();
  const options =
    field.type === "checkboxes"
      ? field.options.map((option, index) => ({ ...option, index })).filter((option) => option.inForm)
      : field.type === "dropdown"
        ? field.options.map((label, index) => ({ label, html: "", index, required: false }))
        : [];
  // Das erste Kästchen, das fehlt, bekommt den Fokus; bei einer Auswahl reicht irgendeins
  const missing = options.find(
    (option) => field.type === "dropdown" || (option.required && !value.chosen.includes(option.index)),
  );
  const invalid = problem ? missing?.index : undefined;
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={describedBy(id, field.hint, problem)}>
      <legend className="mb-1.5 font-medium">
        {field.label}
        {field.required ? (
          <>
            <Required />
            <span className="sr-only"> ({m.issue_field_required_mark()})</span>
          </>
        ) : null}
      </legend>
      <Notes id={id} hint={field.hint} problem={problem} />
      {options.map((option) => (
        <label key={option.index} className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={value.chosen.includes(option.index)}
            aria-required={option.required || undefined}
            aria-invalid={option.index === invalid || undefined}
            onChange={(event) =>
              onChange({ ...value, chosen: toggled(value.chosen, option.index, event.target.checked) })
            }
            className="mt-0.5 size-4 shrink-0 accent-accent"
          />
          {option.html ? <Markdown html={option.html} /> : option.label}
          {option.required ? <Required /> : null}
        </label>
      ))}
    </fieldset>
  );
}
