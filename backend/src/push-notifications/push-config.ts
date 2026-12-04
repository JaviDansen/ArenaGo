import { environment } from "../config/environment";

/**
 * PARTICIPANTE-02 (Bloco C, D-07): provider explícito, `none` por padrão. O transporte real só existe com
 * `PUSH_PROVIDER=expo` E access token (segurança reforçada do Expo). Em `NODE_ENV=test` o provider real é
 * recusado: testes automatizados nunca enviam notificações reais (usar transporte simulado).
 */
export interface PushConfig {
  provider: "none" | "expo";
  expoAccessToken: string | null;
  /** Ocorrências aguardando envio. 500 cobre um pico de chamadas de vários eventos simultâneos. */
  queueLimit: number;
  /** Envios simultâneos ao provedor; 4 limita o uso de sockets sem atrasar chamadas em sequência. */
  concurrency: number;
  /** Prazo por requisição ao provedor. */
  timeoutMs: number;
  /** Retentativas além da primeira, só para falhas transitórias. */
  maxRetries: number;
  /** Validade da ocorrência: depois disso a chamada já foi vista por polling ou perdeu o sentido. */
  occurrenceTtlMs: number;
  /** Espera mínima antes de consultar receipts; o Expo os disponibiliza em até alguns minutos. */
  receiptDelayMs: number;
  /** Tickets sem receipt após este prazo são descartados (estratégia não durável). */
  receiptMaxAgeMs: number;
  /** Tickets acompanhados em memória (limite de recursos). */
  receiptLimit: number;
  /** Intervalo da consulta de receipts. */
  receiptIntervalMs: number;
}

export const PUSH_CONFIG = Symbol("PUSH_CONFIG");

export const DEFAULT_PUSH_TUNING = {
  queueLimit: 500,
  concurrency: 4,
  timeoutMs: 5_000,
  maxRetries: 2,
  occurrenceTtlMs: 120_000,
  receiptDelayMs: 60_000,
  receiptMaxAgeMs: 30 * 60_000,
  receiptLimit: 2_000,
  receiptIntervalMs: 60_000,
} as const;

export function loadPushConfig(env: NodeJS.ProcessEnv = process.env, nodeEnv: string = environment.NODE_ENV): PushConfig {
  const raw = (env.PUSH_PROVIDER ?? "none").trim().toLowerCase();
  if (raw !== "none" && raw !== "expo") throw new Error("PUSH_PROVIDER deve ser 'none' ou 'expo'.");
  if (raw === "none") return { provider: "none", expoAccessToken: null, ...DEFAULT_PUSH_TUNING };
  if (nodeEnv === "test") throw new Error("PUSH_PROVIDER=expo é recusado em NODE_ENV=test: use transporte simulado.");
  const token = env.EXPO_ACCESS_TOKEN?.trim() ?? "";
  if (token.length < 20) throw new Error("PUSH_PROVIDER=expo exige EXPO_ACCESS_TOKEN (segurança reforçada do Expo).");
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(env.EXPO_PUSH_PROJECT_ID ?? "")) {
    throw new Error("PUSH_PROVIDER=expo exige EXPO_PUSH_PROJECT_ID válido.");
  }
  return { provider: "expo", expoAccessToken: token, ...DEFAULT_PUSH_TUNING };
}
