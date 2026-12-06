import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';
import { context, type Ctx } from './context';

export function tempRepo(files: Readonly<Record<string, string>>): Ctx {
	const root = mkdtempSync(join(tmpdir(), 'template-repo-'));
	onTestFinished(() => {
		rmSync(root, { recursive: true, force: true });
	});
	for (const [file, code] of Object.entries(files)) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		writeFileSync(join(root, file), code);
	}
	return context(root);
}
