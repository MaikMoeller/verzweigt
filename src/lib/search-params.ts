import type { SearchSchemaInput } from "@tanstack/react-router";

/**
 * Suchparameter der Seiten lesen. Ungültiges wird zum Ausgangswert statt zu einem Fehler: Die URL kommt von außen. Eigene
 * Funktionen statt Zod, weil jede Seite sie lädt und Zod allein ein Achtel des Startpakets war.
 */

type Field<T> = (value: unknown) => T;

export const optionalText =
  ({ min = 0, max = Number.POSITIVE_INFINITY } = {}): Field<string | undefined> =>
  (value) =>
    typeof value === "string" && value.length >= min && value.length <= max ? value : undefined;

export const text =
  (max?: number): Field<string> =>
  (value) =>
    optionalText({ max })(value) ?? "";

export const optionalOneOf =
  <const T extends string>(values: readonly T[]): Field<T | undefined> =>
  (value) =>
    values.find((candidate) => candidate === value);

export const oneOf =
  <const T extends string>(values: readonly T[], fallback: NoInfer<T>): Field<T> =>
  (value) =>
    optionalOneOf(values)(value) ?? fallback;

/** Ganze Zahl ab `min` */
export const optionalWhole =
  (min: number): Field<number | undefined> =>
  (value) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= min ? value : undefined;

/** Seite einer Liste, ab 1 */
export const pageNumber: Field<number> = (value) => optionalWhole(1)(value) ?? 1;

export const optionalFlag: Field<boolean | undefined> = (value) => (typeof value === "boolean" ? value : undefined);

export const flag: Field<boolean> = (value) => value === true;

type Values<F> = { [K in keyof F]: F[K] extends Field<infer T> ? T : never };

/** Was sich weglassen lässt, steht nicht in der URL; Links müssen es deshalb nicht nennen */
type Optional<T> = { [K in keyof T as undefined extends T[K] ? K : never]?: T[K] } & {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
};

type Output<F> = Optional<Values<F>> extends infer O ? { [K in keyof O]: O[K] } : never;

/** Für `validateSearch`: liest jedes Feld für sich, Unbekanntes fällt weg */
export const searchParams =
  <F extends Record<string, Field<unknown>>>(fields: F) =>
  (search: Partial<Output<F>> & SearchSchemaInput): Output<F> => {
    const given = search as Record<string, unknown>;
    return Object.fromEntries(Object.entries(fields).map(([key, read]) => [key, read(given[key])])) as Output<F>;
  };
