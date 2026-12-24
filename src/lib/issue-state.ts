/** Sperren und Anpinnen von Issues, gemeinsam für Server und Browser */

/**
 * Gründe einer Sperre, wie Forgejo sie im Formular vorschlägt; gespeichert ist der englische Text. Die API nimmt jeden
 * Text an, verlangt aber einen (422 ohne, gemessen gegen 17.0.5).
 */
export const LOCK_REASONS = ["Too heated", "Off-topic", "Resolved", "Spam"] as const;

export type LockReason = (typeof LOCK_REASONS)[number];

export const isLockReason = (value: string): value is LockReason => LOCK_REASONS.some((reason) => reason === value);

/** Ergebnis des Anpinnens; `limit`: Das Repo hat schon so viele angepinnte Issues, wie Forgejo zulässt */
export type PinResult = { ok: true } | { ok: false; reason: "limit" };
