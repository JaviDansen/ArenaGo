import { after, before, mock } from "node:test";
import { Pool } from "pg";

/** Políticas reais continuam sendo instanciadas; só os valores de configuração são sintéticos. */
export function useHttpUnitEnvironment(): void {
  const names = ["ADMIN_IDEMPOTENCY_TTL_SECONDS", "STAFF_IDEMPOTENCY_TTL_SECONDS",
    "PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS", "EVALUATION_IDEMPOTENCY_TTL_SECONDS"];
  const previous = new Map<string, string | undefined>();
  let connectionGuard: ReturnType<typeof mock.method> | undefined;
  before(() => {
    // Composicao DI com Pool/Drizzle reais; qualquer abertura fisica falha explicitamente.
    connectionGuard = mock.method(Pool.prototype, "connect", () => {
      throw new Error("HTTP_UNIT_DATABASE_CONNECTION_FORBIDDEN");
    });
    for (const name of names) {
      previous.set(name, process.env[name]);
      process.env[name] = "60";
    }
  });
  after(() => {
    connectionGuard?.mock.restore();
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
}
