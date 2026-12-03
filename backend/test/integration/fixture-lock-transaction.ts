interface LockClient {
  query(statement: string): Promise<unknown>;
  release(destroy?: boolean): void;
}

/** Ends the blocking transaction and releases its connection before the caller drains the waiter. */
export async function withFixtureLockTransaction<Client extends LockClient, Result>(
  client: Client,
  run: (client: Client) => Promise<Result>,
): Promise<Result> {
  const failures: unknown[] = [];
  let transactionStarted = false;
  let discard = true;
  try {
    await client.query("BEGIN");
    transactionStarted = true;
    const result = await run(client);
    await client.query("COMMIT");
    discard = false;
    return result;
  } catch (error) {
    failures.push(error);
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
        discard = false;
      } catch (rollbackError) {
        failures.push(rollbackError);
      }
    }
    throw error;
  } finally {
    try {
      client.release(discard);
    } catch (releaseError) {
      failures.push(releaseError);
    }
    if (failures.length > 1) throw new AggregateError(failures, "Falhas na transação de contenção da fixture.");
    if (failures.length === 1) throw failures[0];
  }
}
