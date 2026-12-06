import { BlockList, isIP } from "node:net";
import { sanitizeIpAddress } from "../auth/client-metadata.util";

/** Allowlist de todos os saltos confiáveis. Sem valores implícitos para Render,
 * redes privadas ou contagem de saltos: a topologia precisa ser verificada pelo operador. */
export function buildTrustedProxy(raw: string | undefined): false | ((address: string) => boolean) {
  if (raw === undefined || raw.trim() === "") return false;
  const ranges = new BlockList();
  const fail = () => new Error("ARENAGO_TRUSTED_PROXY_CIDRS deve conter somente IPs/CIDRs explícitos, sem faixas universais.");
  for (const entry of raw.split(",")) {
    const parts = entry.trim().split("/");
    const sourceFamily = isIP(parts[0]), address = sanitizeIpAddress(parts[0]);
    if (!sourceFamily || !address || parts.length > 2) throw fail();
    const family = isIP(address);
    const type = family === 4 ? "ipv4" : "ipv6";
    if (parts.length === 1) ranges.addAddress(address, type);
    else {
      const prefix = parts[1];
      if (!/^\d+$/.test(prefix) || Number(prefix) < 1 || Number(prefix) > (sourceFamily === 4 ? 32 : 128)) throw fail();
      const normalizedPrefix = Number(prefix) - (sourceFamily === 6 && family === 4 ? 96 : 0);
      if (normalizedPrefix < 1) throw fail();
      ranges.addSubnet(address, normalizedPrefix, type);
    }
  }
  return address => {
    const normalized = sanitizeIpAddress(address);
    if (!normalized) return false;
    const family = isIP(normalized);
    return family !== 0 && ranges.check(normalized, family === 4 ? "ipv4" : "ipv6");
  };
}

export function configureTrustedProxy(app: { set(name: string, value: unknown): unknown }, env: NodeJS.ProcessEnv = process.env): void {
  app.set("trust proxy", buildTrustedProxy(env.ARENAGO_TRUSTED_PROXY_CIDRS));
}
