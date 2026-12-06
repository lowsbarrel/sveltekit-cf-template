import { appendFileSync, copyFileSync, existsSync, readFileSync } from 'node:fs';

const example = new URL('../.dev.vars.example', import.meta.url);
const target = new URL('../.dev.vars', import.meta.url);
const keyOf = (line: string) => /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];

if (!existsSync(target)) {
	copyFileSync(example, target);
	console.log('created .dev.vars from .dev.vars.example');
} else {
	const present = new Set(readFileSync(target, 'utf8').split('\n').map(keyOf));
	const missing = readFileSync(example, 'utf8')
		.split('\n')
		.filter((line) => keyOf(line) !== undefined && !present.has(keyOf(line)));
	if (missing.length) {
		appendFileSync(target, `\n${missing.join('\n')}\n`);
		console.log(`backfilled into .dev.vars: ${missing.map(keyOf).join(', ')}`);
	}
}
