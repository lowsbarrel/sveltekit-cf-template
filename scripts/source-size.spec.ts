import { describe, expect, it } from 'vitest';
import { sourceViolations } from './source-size';

const msgs = (file: string, code: string) =>
	sourceViolations(file, code).map((v) => `${v.line} ${v.msg}`);

describe('source size and comments', () => {
	it('passes short code with at most two one-line comments and directives', () => {
		const code = `// why one\nconst a = 1;\n// oxlint-disable-next-line x\n// why two\nexport { a };\n`;
		expect(msgs('a.ts', code)).toEqual([]);
	});

	it('flags a doc comment, a multi-line comment and a third comment', () => {
		expect(msgs('a.ts', '/** doc */\nexport const a = 1;\n')).toEqual([
			'1 doc comment - delete it; names and types document the code'
		]);
		expect(msgs('a.ts', '// one\n// two\nexport const a = 1;\n')).toEqual([
			'2 multi-line comment - a comment is one line, if it exists at all'
		]);
		expect(
			msgs('a.ts', '// a\nconst a = 1;\n// b\nconst b = 2;\n// c\nexport { a, b };\n')
		).toEqual(['0 3 comments (limit 2) - keep only the non-obvious constraints']);
	});

	it('counts svelte markup and css comments', () => {
		const code =
			'<script lang="ts">\n// a\n</script>\n<!-- b -->\n\n<p>{x /* c */}</p>\n<style>\n/* d */\n</style>\n';
		expect(msgs('a.svelte', code)).toEqual([
			'0 4 comments (limit 2) - keep only the non-obvious constraints'
		]);
	});

	it('flags more than 400 lines of code but not blank or comment lines', () => {
		const lines = (n: number) =>
			Array.from({ length: n }, (_, i) => `const a${i} = ${i};`).join('\n');
		expect(msgs('a.ts', `${lines(400)}\n\n\n// x\n`)).toEqual([]);
		expect(msgs('a.ts', lines(401))).toEqual([
			'0 401 lines of code - split it by responsibility (limit 400)'
		]);
	});
});
