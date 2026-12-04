import { startAdminRoleManagementAfterPreflight } from './admin-role-management-db-guard';

type BiMigration = { folderMillis: number; hash: string };
type BiPreflightClient = {
  query(statement: string): Promise<{ rows: Record<string, unknown>[] }>;
  release(error?: Error | boolean): void;
};

export async function startAdminGeneralBiAfterPreflight<Client extends BiPreflightClient>(
  pool: { connect(): Promise<Client>; end(): Promise<void> },
  migrations: readonly BiMigration[],
  initialize: (client: Client) => Promise<void>,
) {
  const timestamps = migrations.map(migration => String(migration.folderMillis));
  // The legacy guard owns pool shutdown after a rejected preflight.
  return startAdminRoleManagementAfterPreflight(pool, timestamps, async () => {
    try {
      const client = await pool.connect();
      let discard = true;
      try {
        const { rows } = await client.query(`SELECT created_at::text AS migration, hash
          FROM drizzle.__drizzle_migrations ORDER BY created_at`);
        if (migrations.length !== 9 || rows.length !== migrations.length || rows.some((row, index) =>
          row.migration !== timestamps[index] || row.hash !== migrations[index].hash)) {
          throw new Error('[SEGURANÇA BLOQUEADA] Timestamps ou hashes das nove migrations divergem do checkout.');
        }
        await initialize(client);
        discard = false;
      } finally {
        client.release(discard);
      }
    } finally {
      await pool.end();
    }
  });
}
