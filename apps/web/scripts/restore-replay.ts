import { replayErasures } from '@template/core/accounts/service';
import { buildPorts } from '../src/lib/server/ports';

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) fail('DATABASE_URL is required (the freshly restored database).');

const bindings = {
	...process.env,
	HYPERDRIVE: { connectionString: databaseUrl }
} as unknown as Env;
const composition = buildPorts(bindings);
const { ports } = composition;
if (!ports.accounts.files)
	fail('R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY are required.');

try {
	const { tombstones, deleted } = await replayErasures(ports.accounts);
	console.log(
		`done: ${deleted} user rows removed (of ${tombstones} tombstones; the rest were already absent)`
	);
} finally {
	await composition.close();
}
