/**
 * Übernimmt die Länge einer weitergereichten Datei, aber nur, wenn sie für den Körper gilt, den fetch liefert: fetch
 * entpackt die Antwort, `content-length` nennt dann die gepackte Länge. Und neben `transfer-encoding` gilt sie nicht
 * (RFC 9112, 6.3); Bun liest dann in Stücken und lässt sie trotzdem stehen. Zu kurz angegeben, stünde der Rest der
 * Datei nach dem Ende der Antwort auf der Verbindung und läse sich dort wie die nächste.
 */
export function copyLength(from: Headers, to: Headers): void {
  const length = from.get("content-length");
  if (length && !from.has("content-encoding") && !from.has("transfer-encoding")) to.set("content-length", length);
}
