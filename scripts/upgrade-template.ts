const TEMPLATE_REMOTE = 'template';
const TEMPLATE_REMOTE_URL = 'git@github.com:lowsbarrel/sveltekit-cf-template.git';
const TEMPLATE_BRANCH = 'template/main';

const INFRA = [
	'docs/',
	'AGENTS.md',
	'DESIGN.md',
	'.github/',
	'.agents/skills/',
	'scripts/',
	'apps/web/scripts/',
	'packages/errors/',
	'packages/ui/src/kit/',
	'apps/web/src/lib/server/container.ts',
	'apps/web/src/lib/server/adapters/auth.ts',
	'apps/web/src/lib/server/db/tenant.ts',
	'lefthook.yml',
	'mise.toml',
	'bunfig.toml',
	'oxlint.config',
	'.dependency-cruiser',
	'knip.json',
	'.jscpd.json',
	'tsconfig',
	'vite.config',
	'vitest.config'
];

const fail = (message: string): never => {
	console.error(message);
	process.exit(1);
};

const git = (...args: string[]) => {
	const run = Bun.spawnSync(['git', ...args]);
	return { ok: run.exitCode === 0, out: `${run.stdout.toString()}${run.stderr.toString()}`.trim() };
};

const must = (...args: string[]) => {
	const { ok, out } = git(...args);
	if (!ok) fail(`git ${args.join(' ')} failed:\n${out}`);
	return out;
};

if (must('status', '--porcelain'))
	fail('working tree is not clean - stash or commit before upgrading.');

if (!must('remote').split('\n').includes(TEMPLATE_REMOTE)) {
	must('remote', 'add', TEMPLATE_REMOTE, TEMPLATE_REMOTE_URL);
	console.log(`added remote '${TEMPLATE_REMOTE}' -> ${TEMPLATE_REMOTE_URL}`);
}

console.log(`fetching ${TEMPLATE_REMOTE}...`);
must('fetch', TEMPLATE_REMOTE);

const branch = `upgrade/${new Date().toISOString().slice(0, 10)}`;
must('switch', ...(must('branch', '--list', branch) ? [branch] : ['-c', branch]));
console.log(`on branch ${branch}`);

const merge = git('merge', '--no-commit', '--no-ff', TEMPLATE_BRANCH);
if (merge.ok) {
	if (merge.out.includes('Already up to date'))
		console.log('already up to date - nothing to merge.');
	else {
		console.log('merge applied cleanly and left uncommitted.');
		console.log('review the diff, run the gate, then commit and open a PR.');
	}
	process.exit(0);
}

const conflicts = must('diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
const isInfra = (f: string) =>
	INFRA.some((p) => (p.endsWith('/') ? f.startsWith(p) : f.includes(p)));
const infra = conflicts.filter(isInfra);
const business = conflicts.filter((f) => !isInfra(f));

console.log(`\nmerge stopped with ${conflicts.length} conflicted file(s):\n`);
if (infra.length)
	console.log(`TEMPLATE INFRA (take theirs):\n${infra.map((f) => `  ${f}`).join('\n')}`);
if (business.length)
	console.log(
		`PROJECT / IDENTITY (keep ours, review by hand):\n${business.map((f) => `  ${f}`).join('\n')}`
	);
console.log(
	'\nresolve per docs/guides/upgrading.md, then run the gate. the merge is left uncommitted.'
);
process.exit(1);
