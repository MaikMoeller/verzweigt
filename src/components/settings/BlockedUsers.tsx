import { UserX } from "lucide-react";
import { type FormEvent, useState } from "react";
import { accountKey, type BlockedUser } from "~/lib/account.ts";
import { slugSchema } from "~/lib/schemas/settings.ts";
import { m } from "~/paraglide/messages.js";
import { changeBlocked } from "~/server/fns/account.ts";
import { Avatar } from "../Avatar.tsx";
import { EmptyState } from "../EmptyState.tsx";
import { RelativeTime } from "../RelativeTime.tsx";
import { Button } from "../ui/button.tsx";
import { FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { UserField } from "./UserField.tsx";
import { useScopedAction } from "./use-settings-action.ts";

const KEYS = [accountKey("blocked")] as const;

/**
 * Blockierte Personen: Sie können der Person nicht folgen, ihre Repos nicht beobachten und in ihren Repos keine Issues
 * oder Kommentare schreiben (services/user/block.go)
 */
export function BlockedUsers({ users }: { users: BlockedUser[] }) {
  const unblock = useScopedAction(KEYS, (login: string) => changeBlocked({ data: { login, blocked: false } }));
  return (
    <SettingsPanel title={m.settings_blocked()} description={m.blocked_text()}>
      {users.length === 0 ? (
        <EmptyState icon={<UserX />} title={m.blocked_empty()} />
      ) : (
        <ul aria-label={m.settings_blocked()} className="divide-y divide-border">
          {users.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <Avatar src={user.avatar} name={user.login} size={28} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">
                  {user.login}
                  {user.fullName ? <span className="font-normal text-muted-foreground"> {user.fullName}</span> : null}
                </span>
                {user.blockedAt ? (
                  <span className="text-xs text-muted-foreground">
                    {m.blocked_since()} <RelativeTime iso={user.blockedAt} />
                  </span>
                ) : null}
              </span>
              <Button
                variant="outline"
                size="sm"
                aria-label={m.blocked_unblock_named({ login: user.login })}
                disabled={unblock.mutation.isPending}
                onClick={() => unblock.mutation.mutate(user.login)}
              >
                {m.blocked_unblock()}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {unblock.error ? (
        <p role="alert" className="border-t border-border px-4 py-2.5 text-deleted-foreground">
          {unblock.error}
        </p>
      ) : null}
      <BlockUser />
    </SettingsPanel>
  );
}

function BlockUser() {
  const [login, setLogin] = useState("");
  const block = useScopedAction(
    KEYS,
    (name: string) => changeBlocked({ data: { login: name, blocked: true } }),
    () => setLogin(""),
  );
  const parsed = slugSchema.safeParse(login);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !block.mutation.isPending) block.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.blocked_add()}</h4>
      <UserField label={m.blocked_user()} className="max-w-sm" value={login} onChange={setLogin} />
      <FormFooter error={block.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || block.mutation.isPending}>
          {m.blocked_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
