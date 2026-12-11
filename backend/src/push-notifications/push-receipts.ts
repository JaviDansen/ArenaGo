import { Logger } from "@nestjs/common";
import type { PushTransport } from "./push-types";

export interface ReceiptRevoker {
  revokeInvalidToken(installationId: string, tokenHash: string, bindingId: string): Promise<boolean>;
}

interface TrackedTicket { installationId: string; tokenHash: string; bindingId: string; sentAt: number }

/** Lote máximo por consulta (o Expo aceita até 1000 ids; 300 mantém a requisição pequena). */
export const RECEIPT_BATCH = 300;

/**
 * Receipts do Expo (§9.1). A aceitação do ticket NÃO comprova a entrega ao aparelho; o receipt informa o
 * resultado do provedor (APNs/FCM). Estratégia proporcional e NÃO durável: tickets ficam em memória
 * limitada, são consultados após `delayMs`, e descartados após `maxAgeMs` ou num reinício do processo.
 * `DeviceNotRegistered` revoga a instalação apenas se ela ainda tem o mesmo token do ticket.
 */
export class PushReceiptTracker {
  private readonly tickets = new Map<string, TrackedTicket>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly logger = new Logger("PushReceipts");

  constructor(private readonly transport: PushTransport, private readonly revoker: ReceiptRevoker,
    private readonly options: { delayMs: number; maxAgeMs: number; limit: number; intervalMs: number },
    private readonly now: () => number = Date.now) {}

  track(ticketId: string, installationId: string, tokenHash: string, bindingId: string): void {
    this.tickets.set(ticketId, { installationId, tokenHash, bindingId, sentAt: this.now() });
    while (this.tickets.size > this.options.limit) {
      this.tickets.delete(this.tickets.keys().next().value as string);
      this.logger.warn("PUSH_RECEIPT_TRACKING_DROPPED");
    }
  }

  get size(): number { return this.tickets.size; }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.check(); }, this.options.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Uma consulta por vez; lote limitado; falha do provedor mantém os tickets até a idade máxima. */
  async check(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = this.now();
      for (const [id, ticket] of this.tickets) {
        if (now - ticket.sentAt > this.options.maxAgeMs) this.tickets.delete(id);
      }
      const due = [...this.tickets].filter(([, t]) => now - t.sentAt >= this.options.delayMs).slice(0, RECEIPT_BATCH);
      if (!due.length) return;
      let receipts;
      try {
        receipts = await this.transport.getReceipts(due.map(([id]) => id));
      } catch {
        this.logger.warn("PUSH_RECEIPTS_UNAVAILABLE");
        return;
      }
      for (const [id, ticket] of due) {
        const receipt = receipts.get(id);
        if (!receipt) continue; // Ainda não disponível: nova consulta até `maxAgeMs`.
        this.tickets.delete(id);
        if (receipt.status === "ok") continue;
        if (receipt.error === "DeviceNotRegistered") {
          try { await this.revoker.revokeInvalidToken(ticket.installationId, ticket.tokenHash, ticket.bindingId); }
          catch { this.logger.warn("PUSH_TOKEN_REVOCATION_FAILED"); }
        } else {
          this.logger.warn("PUSH_RECEIPT_REJECTED");
        }
      }
    } finally {
      this.running = false;
    }
  }
}
