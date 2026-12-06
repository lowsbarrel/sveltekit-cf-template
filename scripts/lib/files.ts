import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const ROOT = join(import.meta.dirname, '../..');

// Only specs and what only specs render are skipped: a fixture or harness that ships is checked like any source.
const isTest = (path: string) => /\.(spec|test)\.ts$|\.spec-fixture\.(ts|svelte)$/.test(path);

export interface Files {
	readonly root: string;
	readonly list: readonly string[];
	readonly has: (path: string) => boolean;
	readonly read: (path: string) => string;
	readonly under: (dir: string, ...suffixes: string[]) => string[];
	readonly sources: (dir: string, ...suffixes: string[]) => string[];
}

function listed(root: string): string[] {
	const git = Bun.spawnSync(['git', 'ls-files', '-co', '--exclude-standard', '-z'], { cwd: root });
	if (git.exitCode === 0) return git.stdout.toString().split('\0');
	return readdirSync(root, { recursive: true, withFileTypes: true })
		.filter((d) => d.isFile())
		.map((d) => relative(root, join(d.parentPath, d.name)).split(sep).join('/'))
		.filter((p) => !/(^|\/)(node_modules|\.git)\//.test(p));
}

export function index(root = ROOT): Files {
	const text = new Map<string, string | undefined>();
	const read = (path: string) => {
		if (!text.has(path))
			try {
				text.set(path, readFileSync(join(root, path), 'utf8'));
			} catch {
				text.set(path, undefined);
			}
		return text.get(path);
	};
	const list = listed(root).filter((p) => p !== '' && read(p) !== undefined);
	const known = new Set(list);
	const under = (dir: string, ...suffixes: string[]) =>
		list.filter(
			(p) =>
				(dir === '' || p.startsWith(`${dir}/`)) &&
				(suffixes.length === 0 || suffixes.some((s) => p.endsWith(s)))
		);
	return {
		root,
		list,
		has: (path) => known.has(path),
		read: (path) => {
			const code = known.has(path) ? read(path) : undefined;
			if (code === undefined) throw new Error(`${path} is not a repository file`);
			return code;
		},
		under,
		sources: (dir, ...suffixes) => under(dir, ...suffixes).filter((p) => !isTest(p))
	};
}
