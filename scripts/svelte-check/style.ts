import { all as KNOWN_PROPERTIES } from 'known-css-properties';
import { type Node, type Report, attrValues, kid, kids, str } from './ast';

interface Decl {
	prop: string;
	start: number;
}

const SIDES = ['top', 'bottom', 'left', 'right'];
const SHORTHANDS: Record<string, string[]> = {
	margin: SIDES.map((side) => `margin-${side}`),
	padding: SIDES.map((side) => `padding-${side}`),
	background: [
		'background-image',
		'background-size',
		'background-position',
		'background-repeat',
		'background-origin',
		'background-clip',
		'background-attachment',
		'background-color'
	],
	font: [
		'font-style',
		'font-variant',
		'font-weight',
		'font-stretch',
		'font-size',
		'font-family',
		'line-height'
	],
	border: ['width', 'style', 'color'].flatMap((p) => SIDES.map((side) => `border-${side}-${p}`)),
	'border-width': SIDES.map((side) => `border-${side}-width`),
	'border-style': SIDES.map((side) => `border-${side}-style`),
	'border-color': SIDES.map((side) => `border-${side}-color`),
	'list-style': ['list-style-type', 'list-style-position', 'list-style-image'],
	'border-radius': [
		'border-top-right-radius',
		'border-top-left-radius',
		'border-bottom-right-radius',
		'border-bottom-left-radius'
	],
	transition: [
		'transition-delay',
		'transition-duration',
		'transition-property',
		'transition-timing-function'
	],
	animation: [
		'animation-name',
		'animation-duration',
		'animation-timing-function',
		'animation-delay',
		'animation-iteration-count',
		'animation-direction',
		'animation-fill-mode',
		'animation-play-state'
	],
	'border-image': [
		'border-image-source',
		'border-image-slice',
		'border-image-width',
		'border-image-outset',
		'border-image-repeat'
	],
	'column-rule': ['column-rule-width', 'column-rule-style', 'column-rule-color'],
	columns: ['column-width', 'column-count'],
	flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
	'flex-flow': ['flex-direction', 'flex-wrap'],
	grid: [
		'grid-template-rows',
		'grid-template-columns',
		'grid-template-areas',
		'grid-auto-rows',
		'grid-auto-columns',
		'grid-auto-flow',
		'grid-column-gap',
		'grid-row-gap'
	],
	'grid-area': ['grid-row-start', 'grid-column-start', 'grid-row-end', 'grid-column-end'],
	'grid-column': ['grid-column-start', 'grid-column-end'],
	'grid-gap': ['grid-row-gap', 'grid-column-gap'],
	'grid-row': ['grid-row-start', 'grid-row-end'],
	'grid-template': ['grid-template-columns', 'grid-template-rows', 'grid-template-areas'],
	outline: ['outline-color', 'outline-style', 'outline-width'],
	'text-decoration': ['text-decoration-color', 'text-decoration-style', 'text-decoration-line'],
	'text-emphasis': ['text-emphasis-style', 'text-emphasis-color'],
	mask: [
		'mask-image',
		'mask-mode',
		'mask-position',
		'mask-size',
		'mask-repeat',
		'mask-origin',
		'mask-clip',
		'mask-composite'
	]
};
for (const side of [...SIDES, 'block-end', 'block-start', 'inline-end', 'inline-start'])
	SHORTHANDS[`border-${side}`] = ['width', 'style', 'color'].map((p) => `border-${side}-${p}`);

const KNOWN = new Set(KNOWN_PROPERTIES);
const vendor = (prop: string) => /^-\w+-/.exec(prop)?.[0] ?? '';

function parseDecls(text: string, base: number): { decls: Decl[]; ranges: [number, number][] } {
	const decls: Decl[] = [];
	const ranges: [number, number][] = [];
	let depth = 0;
	let quote = '';
	let segment = 0;
	let colon = -1;
	const flush = (end: number) => {
		const raw = text.slice(segment, end);
		const lead = raw.length - raw.trimStart().length;
		if (colon >= 0 && !raw.trimStart().startsWith('/*')) {
			decls.push({ prop: text.slice(segment + lead, colon).trim(), start: base + segment + lead });
			ranges.push([base + segment + lead, base + segment + raw.trimEnd().length]);
		}
		segment = end + 1;
		colon = -1;
	};
	for (let i = 0; i < text.length; i++) {
		const ch = text[i] ?? '';
		if (quote) {
			if (ch === quote) quote = '';
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === '(' || ch === '{' || ch === '[') depth++;
		else if (ch === ')' || ch === '}' || ch === ']') depth--;
		else if (depth === 0 && ch === ':' && colon < 0) colon = i;
		else if (depth === 0 && ch === ';') flush(i);
	}
	flush(text.length);
	return { decls, ranges };
}

function* stringParts(n: Node | undefined): Generator<Node> {
	if (!n) return;
	const isString = n.type === 'Literal' && typeof n['value'] === 'string';
	if (isString || n.type === 'TemplateLiteral') yield n;
	else if (n.type === 'ConditionalExpression') {
		yield* stringParts(kid(n, 'consequent'));
		yield* stringParts(kid(n, 'alternate'));
	} else if (n.type === 'LogicalExpression') {
		yield* stringParts(kid(n, 'left'));
		yield* stringParts(kid(n, 'right'));
	}
}

function declSets(text: string, base: number, tags: Node[], source: string): Decl[][] {
	const { decls, ranges } = parseDecls(text, base);
	const items = decls.map((d) => ({ start: d.start, decls: [d] }));
	for (const tag of tags) {
		if (ranges.some(([s, e]) => s <= tag.start && tag.start < e)) continue;
		const inline = [...stringParts(kid(tag, 'expression') ?? tag)].flatMap((part) => {
			const inner = part.type === 'TemplateLiteral' ? kids(part, 'expressions') : [];
			const parsed = source.slice(part.start + 1, part.end - 1);
			return declSets(parsed, part.start + 1, inner, source).flat();
		});
		items.push({ start: tag.start, decls: inline });
	}
	return items.sort((a, b) => a.start - b.start).map((i) => i.decls);
}

function styleSets(el: Node, source: string): Decl[][] {
	return kids(el, 'attributes').flatMap((a) => {
		if (a.type === 'StyleDirective') return [[{ prop: str(a, 'name') ?? '', start: a.start + 6 }]];
		const values = attrValues(a);
		const first = values[0];
		const last = values.at(-1);
		if (a.type !== 'Attribute' || str(a, 'name') !== 'style' || source[a.start] === '{') return [];
		if (!first || !last) return [];
		const tags = values.filter((v) => v.type === 'ExpressionTag');
		return declSets(source.slice(first.start, last.end), first.start, tags, source);
	});
}

export function styleRules(el: Node, source: string, report: Report) {
	const seen = new Map<string, Decl>();
	const reported = new Set<Decl>();
	const before = new Set<string>();
	for (const set of styleSets(el, source)) {
		for (const decl of set) {
			const already = seen.get(decl.prop);
			for (const d of already ? [already, decl] : []) {
				if (reported.has(d)) continue;
				const at = { start: d.start, end: d.start };
				report('no-dupe-style-properties', at, `Duplicate property '${d.prop}'.`);
				reported.add(d);
			}
			const prefix = vendor(decl.prop);
			for (const longhand of SHORTHANDS[decl.prop.slice(prefix.length)] ?? [])
				if (before.has(prefix + longhand))
					report(
						'no-shorthand-style-property-overrides',
						{ start: decl.start, end: decl.start },
						`Unexpected shorthand '${decl.prop}' after '${prefix + longhand}'.`
					);
		}
		for (const decl of set) {
			seen.set(decl.prop, decl);
			before.add(decl.prop);
		}
	}
	for (const a of kids(el, 'attributes')) {
		const name = str(a, 'name') ?? '';
		if (a.type !== 'StyleDirective' || name.startsWith('--') || KNOWN.has(name) || vendor(name))
			continue;
		report(
			'no-unknown-style-directive-property',
			{ start: a.start + 6, end: a.start + 6 + name.length },
			`Unexpected unknown style directive property '${name}'.`
		);
	}
}
