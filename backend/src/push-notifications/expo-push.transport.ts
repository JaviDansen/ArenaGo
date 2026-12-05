import { PushPermanentError, PushTransientError, type PushMessage, type PushReceipt, type PushTicket,
  type PushTransport } from "./push-types";

const SEND_URL = "https://exp.host/--/api/v2/push/send";
const RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal })
  => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function detailError(value: Record<string, unknown>): string | null {
  const details = record(value.details);
  return typeof details?.error === "string" ? details.error : null;
}

/**
 * Transporte Expo Push com access token (segurança reforçada). Sem dependência nova: `fetch` nativo do
 * Node. Nunca registra o token do aparelho, o access token ou o corpo das respostas.
 */
export class ExpoPushTransport implements PushTransport {
  constructor(private readonly accessToken: string, private readonly timeoutMs: number,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike) {}

  private async post(url: string, body: unknown): Promise<unknown> {
    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${this.accessToken}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new PushTransientError((error as Error)?.name === "TimeoutError" ? "PUSH_TIMEOUT" : "PUSH_NETWORK");
    }
    if (response.status === 429 || response.status >= 500) throw new PushTransientError(`PUSH_HTTP_${response.status}`);
    if (!response.ok) throw new PushPermanentError(`PUSH_HTTP_${response.status}`);
    try { return await response.json(); } catch { throw new PushTransientError("PUSH_INVALID_RESPONSE"); }
  }

  async send(message: PushMessage): Promise<PushTicket> {
    const body = record(await this.post(SEND_URL, [message]));
    const ticket = Array.isArray(body?.data) ? record(body.data[0]) : null;
    if (ticket?.status === "ok" && typeof ticket.id === "string" && ticket.id) return { status: "ok", id: ticket.id };
    if (ticket?.status === "error") return { status: "error", error: detailError(ticket) };
    throw new PushTransientError("PUSH_INVALID_TICKET");
  }

  async getReceipts(ids: string[]): Promise<Map<string, PushReceipt>> {
    const body = record(await this.post(RECEIPTS_URL, { ids }));
    const data = record(body?.data);
    const receipts = new Map<string, PushReceipt>();
    if (!data) return receipts;
    for (const id of ids) {
      const receipt = record(data[id]);
      if (receipt?.status === "ok") receipts.set(id, { status: "ok" });
      else if (receipt?.status === "error") receipts.set(id, { status: "error", error: detailError(receipt) });
    }
    return receipts;
  }
}
