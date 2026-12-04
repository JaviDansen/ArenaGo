import { StaffCallPublisher, type StaffCallOccurrence } from "../staff-notifications/staff-call-publisher";
import type { PushDispatcher } from "./push-dispatcher";
import type { PushReceiptTracker } from "./push-receipts";

/**
 * Adaptador da STAFF-PUSH-BRIDGE. Recebe a ocorrência já confirmada (pós-COMMIT) e apenas a enfileira:
 * retorna imediatamente, nunca lança e não bloqueia a operação Staff. O contrato
 * `StaffCallOccurrence`/`StaffCallPublisher` é preservado sem alterações.
 */
export class PushStaffCallPublisher extends StaffCallPublisher {
  constructor(private readonly dispatcher: PushDispatcher, private readonly receipts?: PushReceiptTracker) { super(); }

  publish(occurrence: StaffCallOccurrence): void {
    this.dispatcher.enqueue(occurrence);
  }

  shutdown(): void {
    this.dispatcher.stop();
    this.receipts?.stop();
  }
}
