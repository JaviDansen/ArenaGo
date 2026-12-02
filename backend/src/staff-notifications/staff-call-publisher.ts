import { Injectable, Logger } from "@nestjs/common";

type CallRecipient = {
  readonly eventId: string;
  readonly participationId: string;
  readonly recipientUserId: string;
  /** Instante oficial serializado em ISO UTC; não é o relógio do publicador. */
  readonly calledAt: string;
};

export type StaffCallOccurrence = CallRecipient & (
  | { readonly type: "external_entry_called"; readonly callId: string }
  | { readonly type: "station_called"; readonly serviceSessionId: string }
);

/** Porta interna. O adaptador deve retornar prontamente e não bloquear com trabalho síncrono. */
export abstract class StaffCallPublisher {
  abstract publish(occurrence: StaffCallOccurrence): void | Promise<void>;
}

@Injectable()
export class NoopStaffCallPublisher extends StaffCallPublisher {
  publish(_occurrence: StaffCallOccurrence): void { /* transporte ainda não configurado */ }
}

const logger = new Logger("StaffCallPublication");

/** Invocar somente depois de a Promise da transação raiz confirmar COMMIT.
 * Não aguarda adaptador/rede. Captura throw, rejeição e thenables sem expor payload/erro privado.
 * Não fornece durabilidade: uma queda entre COMMIT e execução pode perder a publicação.
 */
export function publishCommittedStaffCall(publisher: StaffCallPublisher, occurrence: StaffCallOccurrence): void {
  void Promise.resolve().then(() => publisher.publish(Object.freeze(occurrence))).catch(() => {
    logger.warn("STAFF_CALL_PUBLICATION_FAILED");
  });
}
