import { isLockReason, type LockReason } from "~/lib/issue-state.ts";
import { m } from "~/paraglide/messages.js";

const TEXT: Record<LockReason, () => string> = {
  "Too heated": m.issue_lock_reason_heated,
  "Off-topic": m.issue_lock_reason_off_topic,
  Resolved: m.issue_lock_reason_resolved,
  Spam: m.issue_lock_reason_spam,
};

/** Grund einer Sperre in der Sprache der Oberfläche; eigene Gründe aus der API bleiben, wie sie sind */
export const lockReasonText = (reason: string) => (isLockReason(reason) ? TEXT[reason]() : reason);
