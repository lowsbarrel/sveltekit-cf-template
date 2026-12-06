import type { Ctx } from './lib/context';
import type { Violation } from './lib/report';

interface Pattern {
	re: RegExp;
	msg: string;
	in?: (file: string) => boolean;
}

const UI_ROOTS = ['apps/web/src', 'packages/ui/src'];
const TOKEN_HOME = 'packages/ui/src/app.css';
const isApp = (f: string) => f.startsWith('apps/');

const NEUTRAL =
	/\b(?:gray|slate|zinc|neutral|stone|red|rose|green|emerald|lime|amber|yellow|orange)-\d|\bbg-white\b/g;
const PATTERNS: Pattern[] = [
	{ re: /\bblue-\d/g, msg: 'raw `blue-` palette - use the `primary-*` brand token' },
	{ re: /\btext-primary-\d/g, msg: '`text-primary-*` - use `text-link`, readable in dark mode' },
	{ re: NEUTRAL, msg: 'raw neutral/status palette - use the semantic tokens so dark mode works' },
	{
		re: /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
		msg: 'hex color - define a token in packages/ui/src/app.css',
		in: (f) => !f.endsWith('.ts')
	},
	{
		re: /<style\b/g,
		msg: 'local CSS - use utilities or extend the primitive in packages/ui',
		in: isApp
	}
];

export function designRule({ files }: Ctx): Violation[] {
	const violations: Violation[] = [];
	for (const file of UI_ROOTS.flatMap((root) => files.sources(root, '.svelte', '.css', '.ts'))) {
		if (file === TOKEN_HOME || file.endsWith('worker-configuration.d.ts')) continue;
		const text = files.read(file);
		for (const p of PATTERNS) {
			if (p.in && !p.in(file)) continue;
			for (const m of text.matchAll(p.re))
				violations.push({
					file,
					line: text.slice(0, m.index).split('\n').length,
					msg: `${p.msg} (\`${m[0]}\`)`
				});
		}
	}
	return violations;
}
