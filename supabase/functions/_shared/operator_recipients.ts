/**
 * Recipients for operator-only emails (incident alerts, paused-scout and
 * abuse digests). They come only from deployment env, with no built-in
 * address, so a self-hosted deployment never mails the upstream maintainer.
 */

/** First env var, in order, that holds at least one comma-separated address. */
export function operatorRecipients(...envNames: string[]): string[] {
  for (const name of envNames) {
    const recipients = (Deno.env.get(name) ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (recipients.length > 0) return recipients;
  }
  return [];
}
