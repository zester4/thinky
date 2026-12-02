import type { TelegramLinkRecord } from "../../shared/types/telegram-link.js";
import { appOrigin, internalHeaders } from "./internal-api.js";

export async function fetchTelegramLinkForMember(telegramUserId: string): Promise<TelegramLinkRecord | undefined> {
  const response = await fetch(
    `${appOrigin()}/api/internal/telegram/link/member?telegramUserId=${encodeURIComponent(telegramUserId)}`,
    { headers: internalHeaders() },
  );

  // A failed lookup is an error, not "not linked": a linked user must not be told they aren't.
  if (!response.ok) {
    throw new Error(`Telegram link lookup failed with HTTP ${response.status}`);
  }

  const body = await response.json() as { link: TelegramLinkRecord | null };
  return body.link ?? undefined;
}

export async function consumeTelegramLinkCodeRemote(input: {
  code: string;
  telegramUserId: string;
  telegramChatId: string;
  telegramUsername?: string;
  telegramDisplayName?: string;
}) {
  let response: Response;
  try {
    response = await fetch(`${appOrigin()}/api/internal/telegram/link/consume`, {
      method: "POST",
      headers: internalHeaders(),
      body: JSON.stringify(input),
    });
  }
  catch {
    return { ok: false as const, reason: "unavailable" as const };
  }

  if (!response.ok) {
    return { ok: false as const, reason: "unavailable" as const };
  }

  return response.json() as Promise<
    | { ok: true; appUserId: string }
    | { ok: false; reason: "invalid" | "expired" }
  >;
}

/** Accepts "link ABC123" or "/link ABC123" as the whole message. */
export { parseTelegramLinkCommand } from "../../shared/telegram-link.js";
