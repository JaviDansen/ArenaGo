interface QueueEntryIdentity {
  id: string;
  experienceId: string;
  experienceName: string;
  /** Ordem histórica exata, não a posição dinâmica. */
  queueOrder: string;
}

export type CurrentParticipationQueueEntry =
  | (QueueEntryIdentity & { status: "waiting"; position: number; serviceSession: null })
  | (QueueEntryIdentity & {
      status: "called";
      position: null;
      serviceSession: {
        id: string;
        status: "pending";
        calledAt: Date;
        station: { id: string; label: string };
      };
    });

export interface RecentParticipationQueueResult {
  /** Stable identity of the resolved occurrence, including removals before a call. */
  queueEntryId: string;
  experienceId: string;
  experienceName: string;
  kind: "completed" | "absent" | "staff_removed";
  /** Only completion exposes its assigned station. */
  stationLabel: string | null;
  /** Receipt-proven successor, only while it is the current waiting entry. */
  requeuedEntryId: string | null;
}

export type ParticipationQueueResult =
  | { kind: "access_denied" }
  | {
      kind: "ok";
      participationId: string;
      /** Instante PostgreSQL da primeira consulta do snapshot, serializável como ISO 8601. */
      observedAt: Date;
      /** Sem fila ou projeção após encerramento operacional efetivo; nunca replay histórico. */
      currentQueueEntry: CurrentParticipationQueueEntry | null;
      recentResults: RecentParticipationQueueResult[];
    };
