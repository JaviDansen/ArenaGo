import type { StaffCallOccurrence } from "../staff-notifications/staff-call-publisher";

/** Texto genérico (§9.2): sem nomes, estação, posição, tokens ou identificadores de conta. */
export const PUSH_CALL_TITLE = "ArenaGO";
export const PUSH_CALL_BODY = "Você tem uma chamada na ArenaGO. Abra o aplicativo para conferir.";
/** Canal Android criado pelo app antes do registro do token. */
export const PUSH_ANDROID_CHANNEL = "arenago-calls";

/** Payload mínimo para o app identificar e CONFERIR a ocorrência; o backend continua a fonte de verdade. */
export interface PushCallData {
  type: "arenago.call";
  kind: StaffCallOccurrence["type"];
  occurrenceId: string;
  participationId: string;
  eventId: string;
}

export function occurrenceId(occurrence: StaffCallOccurrence): string {
  return occurrence.type === "station_called" ? occurrence.serviceSessionId : occurrence.callId;
}

export function occurrenceKey(occurrence: StaffCallOccurrence): string {
  return `${occurrence.type}:${occurrenceId(occurrence)}`;
}

export function callData(occurrence: StaffCallOccurrence): PushCallData {
  return { type: "arenago.call", kind: occurrence.type, occurrenceId: occurrenceId(occurrence),
    participationId: occurrence.participationId, eventId: occurrence.eventId };
}

/** Destino revalidado imediatamente antes do envio. */
export interface PushDeliveryTarget {
  installationId: string;
  token: string;
  tokenHash: string;
}

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: PushCallData;
  priority: "high";
  sound: "default";
  channelId: string;
  /** Segundos de validade no provedor: nunca além da validade da ocorrência. */
  ttl: number;
}

export type PushTicket =
  | { status: "ok"; id: string }
  | { status: "error"; error: string | null };

export type PushReceipt = { status: "ok" } | { status: "error"; error: string | null };

/** Falha transitória (rede, prazo, 429, 5xx): pode ser repetida dentro da validade. */
export class PushTransientError extends Error {
  constructor(readonly code: string) { super(code); this.name = "PushTransientError"; }
}
/** Falha permanente da requisição (credencial, formato): não é repetida. */
export class PushPermanentError extends Error {
  constructor(readonly code: string) { super(code); this.name = "PushPermanentError"; }
}

export interface PushTransport {
  send(message: PushMessage): Promise<PushTicket>;
  getReceipts(ids: string[]): Promise<Map<string, PushReceipt>>;
}

export const PUSH_TRANSPORT = Symbol("PUSH_TRANSPORT");
