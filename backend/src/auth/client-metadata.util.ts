import { isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import type { ClientMetadata } from "./auth.types";

export interface ClientMetadataSource extends IncomingMessage {
  ip?: string;
}

/**
 * Sanitiza IPv4/IPv6 e normaliza IPv4-mapped decimal ou hexadecimal para IPv4.
 * Rejeita valores inválidos antes de interpretar a representação binária.
 */
export function sanitizeIpAddress(ip?: string | null): string | null {
  if (!ip || typeof ip !== "string") return null;
  const trimmed = ip.trim();
  if (!trimmed) return null;

  const family = isIP(trimmed);
  if (!family) return null;
  if (family === 4) return trimmed;
  // IPv4-mapped é um prefixo binário de 96 bits, não um prefixo textual.
  // Expandir também a cauda decimal e :: evita interpretar ::ffff:7f00:1 como IPv6 puro.
  let expanded = trimmed.toLowerCase().split("%", 1)[0];
  if (expanded.includes(".")) {
    const lastColon = expanded.lastIndexOf(":");
    const octets = expanded.slice(lastColon + 1).split(".").map(Number);
    expanded = `${expanded.slice(0, lastColon + 1)}${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }
  const halves = expanded.split("::");
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const groups = (halves.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left)
    .map(group => Number.parseInt(group, 16));
  if (groups.length === 8 && groups.slice(0, 5).every(group => group === 0) && groups[5] === 0xffff) {
    return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join(".");
  }
  return trimmed;
}

export function sanitizeUserAgent(ua?: string | null): string | null {
  if (!ua || typeof ua !== "string") return null;
  const trimmed = ua.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 255) : null;
}

/**
 * Extrai metadados do cliente de forma segura:
 * - Nunca lê diretamente cabeçalhos arbitrários como `X-Forwarded-For`, `X-Real-IP`,
 *   `CF-Connecting-IP` ou `Forwarded` enviados pelo cliente (prevenindo spoofing de IP
 *   para burlar o rate limit de login/cadastro).
 * - Utiliza apenas `req.socket.remoteAddress` (endereço real do socket TCP) ou `req.ip`
 *   resolvido pelo adaptador HTTP quando `trust proxy` estiver explicitamente configurado
 *   de forma segura no servidor.
 */
export function extractClientMetadata(req: ClientMetadataSource): ClientMetadata {
  const userAgentHeader = req.headers?.["user-agent"];
  const userAgent = sanitizeUserAgent(
    typeof userAgentHeader === "string" ? userAgentHeader : null,
  );

  // req.ip percorre XFF da direita para a esquerda somente nos IPs/CIDRs explicitamente
  // confiáveis em main.ts. Padrão local: nenhum proxy; não há confiança por número de saltos.
  // Prioriza o endereço validado pela camada HTTP
  // ou o endereço direto do socket TCP (`req.socket.remoteAddress`), ignorando headers X-Forwarded-For crus.
  const rawIp = req.ip ?? req.socket?.remoteAddress ?? null;
  const ipAddress = sanitizeIpAddress(rawIp);

  return {
    ipAddress,
    userAgent,
  };
}
