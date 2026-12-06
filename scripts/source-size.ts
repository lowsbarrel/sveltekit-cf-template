import ts from 'typescript';
import type { Ctx } from './lib/context';
import type { Violation } from './lib/report';
import { workspaces } from './repo-rules';

interface Comment {
	pos: number;
	text: string;
}

const MAX_LINES = 400;
const MAX_COMMENTS = 2;
const DIRECTIVE =
	/^(oxlint-|check-svelte-ignore|@ts-|svelte-ignore|prettier-ignore|@vite-ignore|<reference\s|@type\s*\{|@satisfies\s*\{)/;
const CONFIG = /^(\.dependency-cruiser\.ts|[\w.-]+\.config\.(js|ts|cjs))$/;
const SOURCE = ['.ts', '.js', '.svelte', '.css'];

function jsComments(code: string, offset = 0, kind = ts.ScriptKind.TS): Comment[] {
	if (!/\/[/*]/.test(code)) return [];
	const sf = ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, false, kind);
	const spans: number[] = [];
	const visit = (node: ts.Node) => {
		if (
			ts.isStringLiteral(node) ||
			ts.isRegularExpressionLiteral(node) ||
			ts.isNoSubstitutionTemplateLiteral(node) ||
			ts.isTemplateHead(node) ||
			ts.isTemplateMiddle(node) ||
			ts.isTemplateTail(node)
		)
			spans.push(node.getStart(sf), node.end);
		ts.forEachChild(node, visit);
	};
	visit(sf);
	const out: Comment[] = [];
	let s = 0;
	for (let i = 0; i < code.length; i++) {
		while (s < spans.length && (spans[s + 1] ?? 0) <= i) s += 2;
		if (s < spans.length && (spans[s] ?? 0) <= i) {
			i = (spans[s + 1] ?? 0) - 1;
			continue;
		}
		const next = code[i + 1];
		if (code[i] !== '/' || (next !== '/' && next !== '*')) continue;
		const end = next === '/' ? code.indexOf('\n', i) : code.indexOf('*/', i + 2) + 2;
		const stop = next === '/' ? (end < 0 ? code.length : end) : end < 2 ? code.length : end;
		out.push({ pos: offset + i, text: code.slice(i, stop).replace(/\r$/, '') });
		i = stop - 1;
	}
	return out;
}

function cssComments(code: string, offset = 0): Comment[] {
	const out: Comment[] = [];
	for (let i = 0; i < code.length; i++) {
		const c = code[i];
		if (c === '"' || c === "'") {
			for (i++; i < code.length && code[i] !== c; i++) if (code[i] === '\\') i++;
		} else if (c === '/' && code[i + 1] === '*') {
			const end = code.indexOf('*/', i + 2);
			const stop = end < 0 ? code.length : end + 2;
			out.push({ pos: offset + i, text: code.slice(i, stop) });
			i = stop - 1;
		}
	}
	return out;
}

function expressionComments(markup: string): Comment[] {
	const out: Comment[] = [];
	let depth = 0;
	for (let i = 0; i < markup.length; i++) {
		const c = markup[i];
		if (c === '{') depth++;
		else if (c === '}') depth = Math.max(0, depth - 1);
		else if (depth === 0) continue;
		else if (c === '"' || c === "'" || c === '`') {
			for (i++; i < markup.length && markup[i] !== c; i++) if (markup[i] === '\\') i++;
		} else if (c === '/' && (markup[i + 1] === '/' || markup[i + 1] === '*')) {
			const end = markup[i + 1] === '/' ? markup.indexOf('\n', i) : markup.indexOf('*/', i + 2) + 2;
			const stop = end < i ? markup.length : end;
			out.push({ pos: i, text: markup.slice(i, stop) });
			i = stop - 1;
		}
	}
	return out;
}

function svelteComments(code: string): Comment[] {
	const out: Comment[] = [];
	let markup = code;
	for (const m of code.matchAll(/(<script[^>]*>)([\s\S]*?)<\/script>/g)) {
		const [whole, open = '', body = ''] = m;
		out.push(...jsComments(body, m.index + open.length));
		markup = markup.replace(whole, ' '.repeat(whole.length));
	}
	for (const m of code.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)) {
		const [whole, open = '', body = ''] = m;
		out.push(...cssComments(body, m.index + open.length));
		markup = markup.replace(whole, ' '.repeat(whole.length));
	}
	for (const m of markup.matchAll(/<!--[\s\S]*?-->/g)) {
		out.push({ pos: m.index, text: m[0] });
		markup = markup.replace(m[0], ' '.repeat(m[0].length));
	}
	return [...out, ...expressionComments(markup)];
}

function commentsOf(file: string, code: string): Comment[] {
	if (file.endsWith('.css')) return cssComments(code);
	if (file.endsWith('.svelte')) return svelteComments(code);
	return jsComments(code, 0, /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS);
}

function codeLines(code: string, comments: readonly Comment[]): number {
	let masked = '';
	let cursor = 0;
	for (const c of [...comments].sort((a, b) => a.pos - b.pos)) {
		if (c.pos < cursor) continue;
		masked += code.slice(cursor, c.pos) + c.text.replace(/[^\n]/g, ' ');
		cursor = c.pos + c.text.length;
	}
	masked += code.slice(cursor);
	return masked.split('\n').filter((line) => line.trim() !== '').length;
}

export function sourceViolations(file: string, code: string): Violation[] {
	if (file.endsWith('worker-configuration.d.ts')) return [];
	const out: Violation[] = [];
	const found = commentsOf(file, code);
	const lines = codeLines(code, found);
	if (lines > MAX_LINES)
		out.push({
			file,
			line: 0,
			msg: `${lines} lines of code - split it by responsibility (limit ${MAX_LINES})`
		});
	const comments = found
		.map((c) => ({
			...c,
			line: code.slice(0, c.pos).split('\n').length,
			body: c.text.replace(/^(\/\/+!?|\/\*+!?|<!--)\s*/, '')
		}))
		.filter((c) => !DIRECTIVE.test(c.body))
		.sort((a, b) => a.pos - b.pos);
	const doc = comments.find((c) => /^(\/\/\/|\/\/!|\/\*\*|\/\*!)/.test(c.text));
	const multi = comments.find(
		(c, i) => c.text.includes('\n') || comments[i - 1]?.line === c.line - 1
	);
	if (doc)
		out.push({
			file,
			line: doc.line,
			msg: 'doc comment - delete it; names and types document the code'
		});
	else if (multi)
		out.push({
			file,
			line: multi.line,
			msg: 'multi-line comment - a comment is one line, if it exists at all'
		});
	if (comments.length > MAX_COMMENTS)
		out.push({
			file,
			line: 0,
			msg: `${comments.length} comments (limit ${MAX_COMMENTS}) - keep only the non-obvious constraints`
		});
	return out;
}

export function sourceSizeRule({ files }: Ctx): Violation[] {
	const configs = (dir: string) =>
		files.list.filter((p) => {
			const name = dir === '' ? p : p.startsWith(`${dir}/`) ? p.slice(dir.length + 1) : '/';
			return CONFIG.test(name);
		});
	const checked = [
		...workspaces(files).flatMap((ws) => [
			...['src', 'tests', 'e2e', 'smoke', 'scripts'].flatMap((dir) =>
				files.under(`${ws}/${dir}`, ...SOURCE)
			),
			...configs(ws)
		]),
		...files.under('scripts', '.ts'),
		...configs('')
	];
	return checked.flatMap((file) => sourceViolations(file, files.read(file)));
}
