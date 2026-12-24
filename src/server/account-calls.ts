import type {
  AccountEmail,
  BlockedUser,
  CreatedOAuthApp,
  KeysPage,
  OAuthApp,
  Profile,
  ProfileOptions,
} from "../lib/account.ts";
import type { SettingsResult } from "../lib/settings-types.ts";
import {
  toBlockedUser,
  toEmails,
  toGpgKey,
  toOAuthApp,
  toProfileOptions,
  toSettingsOptions,
  toSshKey,
} from "./account.ts";
import { replaceViewer } from "./auth/session.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import { toViewer } from "./forgejo/map.ts";
import { settingsCall } from "./settings-calls.ts";

/**
 * Aufrufe an Forgejo für das eigene Konto, alle unter /user (routers/api/v1/api.go); Forgejo nimmt die Person aus dem
 * Token, eine fremde lässt sich so nicht ändern. Die Server-Funktionen in src/server/fns/account*.ts nutzen sie.
 */

/** Höchstens so viele je Liste; Forgejo begrenzt eine Seite auf MAX_RESPONSE_ITEMS (50) */
const LIMIT = 50;

const NO_CONTENT = { parseAs: "text" } as const;

export async function loadProfile(): Promise<Result<Profile>> {
  const [user, settings] = await Promise.all([
    call(() => forgejo().GET("/user")),
    call(() => forgejo().GET("/user/settings")),
  ]);
  if (!user.ok) return user;
  if (!settings.ok) return settings;
  return {
    ok: true,
    data: {
      login: user.data.login ?? "",
      avatar: user.data.avatar_url ?? "",
      options: toProfileOptions(settings.data),
    },
  };
}

/** Liest die Person nach einer Änderung an Name oder Avatar neu und legt sie in die Sitzung (replaceViewer) */
export async function refreshViewer(): Promise<void> {
  const user = await call(() => forgejo().GET("/user"));
  const viewer = user.ok ? toViewer(user.data) : null;
  if (viewer) await replaceViewer(viewer);
}

export const updateProfile = (changed: Partial<ProfileOptions>): Promise<SettingsResult> =>
  settingsCall(() => forgejo().PATCH("/user/settings", { body: toSettingsOptions(changed) }));

/**
 * Ein Bild, das Forgejo nicht lesen kann, beantwortet die API mit 500 (UpdateAvatar in routers/api/v1/user/avatar.go);
 * das Format ist vorher geprüft, also ist es fast immer das Bild selbst.
 */
export const uploadAvatar = async (image: string): Promise<SettingsResult> =>
  imageResult(await settingsCall(() => forgejo().POST("/user/avatar", { body: { image }, ...NO_CONTENT })));

/** Ein unbekannter Fehler beim Hochladen eines Avatars ist fast immer das Bild (auch für Organisationen) */
export const imageResult = (result: SettingsResult): SettingsResult =>
  !result.ok && result.reason === "unknown" ? { ok: false, reason: "image_invalid" } : result;

export const deleteAvatar = (): Promise<SettingsResult> =>
  settingsCall(() => forgejo().DELETE("/user/avatar", NO_CONTENT));

export async function loadKeys(): Promise<Result<KeysPage>> {
  const query = { limit: LIMIT };
  const [ssh, gpg, token] = await Promise.all([
    call(() => forgejo().GET("/user/keys", { params: { query } })),
    call(() => forgejo().GET("/user/gpg_keys", { params: { query } })),
    call(() => forgejo().GET("/user/gpg_key_token", { parseAs: "text" })),
  ]);
  if (!ssh.ok) return ssh;
  if (!gpg.ok) return gpg;
  return {
    ok: true,
    data: { ssh: ssh.data.map(toSshKey), gpg: gpg.data.map(toGpgKey), gpgToken: token.ok ? String(token.data) : "" },
  };
}

export const deleteSshKey = (id: number): Promise<SettingsResult> =>
  settingsCall(() => forgejo().DELETE("/user/keys/{id}", { params: { path: { id } }, ...NO_CONTENT }));

/**
 * Ohne Signatur nimmt Forgejo den Schlüssel nur, wenn eine seiner Adressen bestätigt zum Konto gehört; mit Signatur
 * über das Token gilt er als bestätigt (CreateUserGPGKey in routers/api/v1/user/gpg_key.go)
 */
export const addGpgKey = (input: { key: string; signature: string }): Promise<SettingsResult> =>
  settingsCall(() =>
    forgejo().POST("/user/gpg_keys", {
      body: { armored_public_key: input.key, ...(input.signature ? { armored_signature: input.signature } : {}) },
    }),
  );

/**
 * Bestätigt einen vorhandenen Schlüssel mit einer Signatur über das Token (VerifyUserGPGKey in
 * routers/api/v1/user/gpg_key.go); Forgejo nimmt auch die des vorigen Tokens. Eine falsche Signatur kommt als 422.
 */
export const verifyGpgKey = (input: { keyId: string; signature: string }): Promise<SettingsResult> =>
  settingsCall(() =>
    forgejo().POST("/user/gpg_key_verify", {
      body: { key_id: input.keyId, armored_signature: input.signature },
    }),
  );

export const deleteGpgKey = (id: number): Promise<SettingsResult> =>
  settingsCall(() => forgejo().DELETE("/user/gpg_keys/{id}", { params: { path: { id } }, ...NO_CONTENT }));

export async function loadEmails(): Promise<Result<AccountEmail[]>> {
  const emails = await call(() => forgejo().GET("/user/emails"));
  return emails.ok ? { ok: true, data: toEmails(emails.data) } : emails;
}

export const addEmail = (email: string): Promise<SettingsResult> =>
  settingsCall(() => forgejo().POST("/user/emails", { body: { emails: [email] } }));

/** Die Hauptadresse lässt Forgejo nicht löschen (DeleteEmailAddresses in services/user/email.go) */
export const deleteEmail = (email: string): Promise<SettingsResult> =>
  settingsCall(() => forgejo().DELETE("/user/emails", { body: { emails: [email] }, ...NO_CONTENT }));

export async function loadOAuthApps(): Promise<Result<OAuthApp[]>> {
  const apps = await call(() => forgejo().GET("/user/applications/oauth2", { params: { query: { limit: LIMIT } } }));
  return apps.ok ? { ok: true, data: apps.data.map(toOAuthApp) } : apps;
}

/** Client-ID und Secret kommen nur in dieser Antwort; Verzweigt reicht sie einmal an den Browser und vergisst sie */
export const createOAuthApp = (input: {
  name: string;
  redirectUris: string[];
  confidential: boolean;
}): Promise<SettingsResult<CreatedOAuthApp>> =>
  settingsCall(
    () =>
      forgejo().POST("/user/applications/oauth2", {
        body: { name: input.name, redirect_uris: input.redirectUris, confidential_client: input.confidential },
      }),
    (_response, data) => {
      const app = (data ?? {}) as { name?: string; client_id?: string; client_secret?: string };
      return { name: app.name ?? "", clientId: app.client_id ?? "", clientSecret: app.client_secret ?? "" };
    },
  );

export const deleteOAuthApp = (id: number): Promise<SettingsResult> =>
  settingsCall(() => forgejo().DELETE("/user/applications/oauth2/{id}", { params: { path: { id } }, ...NO_CONTENT }));

export async function loadBlocked(): Promise<Result<BlockedUser[]>> {
  const list = await call(() => forgejo().GET("/user/list_blocked", { params: { query: { limit: LIMIT } } }));
  if (!list.ok) return list;
  const users = await Promise.all(
    list.data.map(async (entry) => {
      const found = await call(() =>
        forgejo().GET("/users/search", { params: { query: { uid: entry.block_id ?? 0, limit: 1 } } }),
      );
      return toBlockedUser(entry, found.ok ? found.data.data?.[0] : undefined);
    }),
  );
  return { ok: true, data: users };
}

/**
 * Blockieren und Aufheben über den Namen (BlockUser und UnblockUser in routers/api/v1/user/user.go). Eine unbekannte
 * Person (404) heißt hier wie eine Organisation (422, settingsFailure) „nicht gefunden“.
 */
export async function setBlocked(login: string, blocked: boolean): Promise<SettingsResult> {
  const params = { path: { username: login } };
  const result = await settingsCall(() =>
    blocked
      ? forgejo().PUT("/user/block/{username}", { params, ...NO_CONTENT })
      : forgejo().PUT("/user/unblock/{username}", { params, ...NO_CONTENT }),
  );
  return !result.ok && result.reason === "not_found" ? { ok: false, reason: "user_not_found" } : result;
}
