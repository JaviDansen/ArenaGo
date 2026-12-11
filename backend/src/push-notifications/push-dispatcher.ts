import { Logger } from "@nestjs/common";
import type { StaffCallOccurrence } from "../staff-notifications/staff-call-publisher";
import type { PushConfig } from "./push-config";
import type { PushReceiptTracker } from "./push-receipts";
import { callData, occurrenceKey, PUSH_ANDROID_CHANNEL, PUSH_CALL_BODY, PUSH_CALL_TITLE, PushPermanentError,
  PushTransientError, type PushDeliveryTarget, type PushTransport } from "./push-types";

export interface DeliveryRepository {
  findDeliveryTarget(occurrence: StaffCallOccurrence): Promise<PushDeliveryTarget | null>;
  revokeInvalidToken(installationId: string, tokenHash: string, bindingId: string): Promise<boolean>;
}

interface QueuedOccurrence { occurrence: StaffCallOccurrence; key: string; attempts: number; notBefore: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Backoff entre tentativas: curto o bastante para caber na validade de 120 s. */
export const PUSH_BACKOFF_MS = [1_000, 4_000, 10_000] as const;
/** Ocorrências já aceitas lembradas para deduplicação (memória limitada). */
export const PUSH_DEDUP_LIMIT = 2_000;

export type DispatchOutcome =
  | "sent" | "expired" | "not_eligible" | "provider_rejected" | "token_invalid" | "retry_scheduled" | "failed";

function validOccurrence(o: StaffCallOccurrence): boolean {
  const id = o?.type === "station_called" ? o.serviceSessionId : o?.type === "external_entry_called" ? o.callId : null;
  return typeof id === "string" && UUID.test(id) && UUID.test(o.eventId ?? "") && UUID.test(o.participationId ?? "")
    && UUID.test(o.recipientUserId ?? "") && typeof o.calledAt === "string" && Number.isFinite(Date.parse(o.calledAt));
}

/**
 * Entrega de melhor esforço pós-commit (D-08), sem outbox. `enqueue` é síncrono e nunca lança: a operação
 * Staff já confirmada não espera nem é afetada por esta fila. Limitações (documentadas no relatório):
 * - Não durável: reinício do processo perde a fila e os tickets.
 * - Entre a última revalidação e a entrega pelo provedor, a chamada pode ser resolvida; o app sempre
 *   confere o estado oficial antes de apresentar a chamada (§10.3).
 * - Timeout ambíguo pode gerar notificação duplicada no aparelho; o app deduplica a vibração por ocorrência.
 */
export class PushDispatcher {
  private readonly queue: QueuedOccurrence[] = [];
  private readonly accepted = new Set<string>();
  private active = 0;
  private wakeTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private readonly logger = new Logger("PushDispatcher");
  /** Observação para testes e diagnóstico; nunca contém token. */
  onOutcome: (key: string, outcome: DispatchOutcome) => void = () => {};

  constructor(private readonly transport: PushTransport, private readonly repository: DeliveryRepository,
    private readonly receipts: PushReceiptTracker, private readonly config: Pick<PushConfig,
      "queueLimit" | "concurrency" | "maxRetries" | "occurrenceTtlMs">,
    private readonly now: () => number = Date.now) {}

  enqueue(occurrence: StaffCallOccurrence): boolean {
    try {
      if (this.stopped || !validOccurrence(occurrence)) return false;
      const key = occurrenceKey(occurrence);
      if (this.accepted.has(key)) return false;
      if (this.queue.length >= this.config.queueLimit) {
        this.logger.warn("PUSH_QUEUE_FULL");
        return false;
      }
      this.accepted.add(key);
      while (this.accepted.size > PUSH_DEDUP_LIMIT) this.accepted.delete(this.accepted.values().next().value as string);
      this.queue.push({ occurrence, key, attempts: 0, notBefore: 0 });
      this.pump();
      return true;
    } catch {
      return false;
    }
  }

  get pending(): number { return this.queue.length + this.active; }

  stop(): void {
    this.stopped = true;
    this.queue.length = 0;
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    this.wakeTimer = null;
  }

  private pump(): void {
    if (this.stopped) return;
    const now = this.now();
    while (this.active < this.config.concurrency) {
      const index = this.queue.findIndex((item) => item.notBefore <= now);
      if (index < 0) break;
      const [item] = this.queue.splice(index, 1);
      this.active += 1;
      void this.process(item).finally(() => { this.active -= 1; this.pump(); });
    }
    this.scheduleWake();
  }

  private scheduleWake(): void {
    if (this.wakeTimer || !this.queue.length || this.active >= this.config.concurrency) return;
    const next = Math.min(...this.queue.map((item) => item.notBefore));
    this.wakeTimer = setTimeout(() => { this.wakeTimer = null; this.pump(); }, Math.max(0, next - this.now()));
    this.wakeTimer.unref?.();
  }

  private expiresAt(occurrence: StaffCallOccurrence): number {
    return Date.parse(occurrence.calledAt) + this.config.occurrenceTtlMs;
  }

  private async process(item: QueuedOccurrence): Promise<void> {
    const outcome = await this.attempt(item).catch((): DispatchOutcome => "failed");
    if (outcome === "retry_scheduled") return;
    this.onOutcome(item.key, outcome);
  }

  private retry(item: QueuedOccurrence): DispatchOutcome {
    const delay = PUSH_BACKOFF_MS[Math.min(item.attempts - 1, PUSH_BACKOFF_MS.length - 1)];
    if (this.stopped || this.queue.length >= this.config.queueLimit || item.attempts > this.config.maxRetries
        || this.now() + delay >= this.expiresAt(item.occurrence)) {
      this.logger.warn("PUSH_DELIVERY_ABANDONED");
      return "failed";
    }
    this.queue.push({ ...item, notBefore: this.now() + delay });
    this.onOutcome(item.key, "retry_scheduled");
    return "retry_scheduled";
  }

  private async attempt(item: QueuedOccurrence): Promise<DispatchOutcome> {
    item.attempts += 1;
    const remainingMs = this.expiresAt(item.occurrence) - this.now();
    if (remainingMs <= 0) return "expired";
    let target: PushDeliveryTarget | null;
    try {
      target = await this.repository.findDeliveryTarget(item.occurrence);
    } catch {
      return this.retry(item);
    }
    if (!target) return "not_eligible";
    const ttl = Math.min(target.ttl, Math.floor((this.expiresAt(item.occurrence) - this.now()) / 1000));
    if (this.stopped || ttl <= 0) return "expired";
    try {
      const ticket = await this.transport.send({ to: target.token, title: PUSH_CALL_TITLE, body: PUSH_CALL_BODY,
        data: callData(item.occurrence), priority: "high", sound: "default", channelId: PUSH_ANDROID_CHANNEL,
        ttl });
      if (ticket.status === "ok") {
        this.receipts.track(ticket.id, target.installationId, target.tokenHash, target.bindingId);
        return "sent";
      }
      if (ticket.error === "DeviceNotRegistered") {
        await this.repository.revokeInvalidToken(target.installationId, target.tokenHash, target.bindingId).catch(() => false);
        return "token_invalid";
      }
      if (ticket.error === "MessageRateExceeded") return this.retry(item);
      this.logger.warn("PUSH_TICKET_REJECTED");
      return "provider_rejected";
    } catch (error) {
      if (error instanceof PushTransientError) return this.retry(item);
      this.logger.warn(error instanceof PushPermanentError ? "PUSH_PROVIDER_REJECTED" : "PUSH_SEND_FAILED");
      return "provider_rejected";
    }
  }
}
