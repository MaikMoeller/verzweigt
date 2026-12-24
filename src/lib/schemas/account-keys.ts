import { z } from "zod";

export const gpgKeySchema = z.object({
  key: z.string().trim().min(1).max(65_536),
  signature: z.string().trim().max(16_384),
});

/**
 * Name bis 255 Zeichen und nur http(s)-Adressen, wie das Formular im Forgejo-UI (EditOAuth2ApplicationForm in
 * services/forms/user_form.go: ValidUrlList); die API selbst prüft die Adressen nicht
 */
export const oauthAppSchema = z.object({
  name: z.string().trim().min(1).max(255),
  redirectUris: z
    .array(z.url({ protocol: /^https?$/ }).max(2048))
    .min(1)
    .max(20),
  confidential: z.boolean(),
});

/** Die Schlüssel-ID wie in der Liste (16 Hex-Zeichen, KeyID in models/asymkey/gpg_key.go) und die Signatur */
export const gpgVerifySchema = z.object({
  keyId: z.string().regex(/^[0-9A-F]{1,16}$/i),
  signature: z.string().trim().min(1).max(16_384),
});
