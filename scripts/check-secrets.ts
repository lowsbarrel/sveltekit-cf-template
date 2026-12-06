import { index, type Files } from './lib/files';
import { print, type Violation } from './lib/report';

const PATTERNS: [RegExp, string][] = [
	[
		/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----(?:\r?\n|\\n)[A-Za-z0-9+/=]{20}/,
		'private key'
	],
	[/AGE-SECRET-KEY-(?:PQ-)?1[0-9A-Z]{58}/, 'age secret key'],
	[/AKIA[0-9A-Z]{16}/, 'AWS access key id'],
	[/GOCSPX-[A-Za-z0-9_-]{20,}/, 'Google OAuth client secret'],
	[/sk_(?:live|test)_[A-Za-z0-9]{16,}/, 'Stripe secret key'],
	[/creem_(?:live|test)_[A-Za-z0-9]{20,}/, 'Creem API key'],
	[/xox[baprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
	[/gh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
	[/[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@(?!localhost|127\.0\.0\.1)/, 'credential in a URL'],
	[/"d"\s*:\s*"[A-Za-z0-9_-]{20,}"/, 'private JWK']
];
const WRANGLER = 'apps/web/wrangler.jsonc';
const SECRET_VARS = [
	'BETTER_AUTH_SECRET',
	'DATABASE_URL',
	'CREEM_API_KEY',
	'CREEM_WEBHOOK_SECRET',
	'GOOGLE_CLIENT_SECRET',
	'R2_SECRET_ACCESS_KEY'
];

export function secrets(files: Files): Violation[] {
	const found: Violation[] = [];
	for (const file of files.list) {
		if (/(\.(png|jpe?g|gif|ico|svg|woff2?|lock)$)|(paraglide\/)/.test(file)) continue;
		if (file === 'scripts/check-secrets.ts') continue;
		const content = files.read(file);
		for (const [re, label] of PATTERNS)
			if (re.test(content)) found.push({ file, line: 0, msg: `looks like a ${label}` });
	}
	if (files.has(WRANGLER))
		for (const v of SECRET_VARS)
			if (new RegExp(`^\\s*["']${v}["']\\s*:\\s*["'][^"']`, 'm').test(files.read(WRANGLER)))
				found.push({
					file: WRANGLER,
					line: 0,
					msg: `${v} is a secret - use \`wrangler secret put\`, never wrangler.jsonc`
				});
	return found;
}

if (import.meta.main) {
	const found = secrets(index());
	if (found.length)
		console.error(
			'Rotate the credential immediately if real. If it is a false positive, refine scripts/check-secrets.ts.\n'
		);
	print('check:secrets', found, 'no tracked secrets');
}
