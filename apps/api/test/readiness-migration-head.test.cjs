const fs = require('node:fs');
const path = require('node:path');

function check(name, condition, detail) {
  if (!condition) throw new Error(`${name}: ${JSON.stringify(detail)}`);
  console.log(`PASS ${name}`);
}

async function main() {
  const migrationRoot = path.resolve(__dirname, '../../../prisma/migrations');
  const latestMigration = fs
    .readdirSync(migrationRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .at(-1);

  // A stale deployment variable must never lower the schema required by the
  // application artifact. Overrides are allowed only to move the gate forward.
  process.env.REQUIRED_MIGRATION = '20260615161213_init';
  const { REQUIRED_MIGRATION } = require('../dist/common/observability/release.js');
  const { HealthController } = require('../dist/common/observability/health.controller.js');
  check('readiness contract tracks migration head', REQUIRED_MIGRATION === latestMigration, {
    required: REQUIRED_MIGRATION,
    latest: latestMigration,
  });

  let queryCount = 0;
  const controller = new HealthController({
    $queryRaw: async () => (++queryCount === 1 ? [{ ok: 1 }] : []),
  });
  const response = {
    statusCode: 0,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await controller.readiness(response);
  check('readiness rejects a database missing migration head', response.statusCode === 503, response);
  check(
    'readiness reports the exact missing migration head',
    response.body?.requiredMigration === latestMigration,
    response.body,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
