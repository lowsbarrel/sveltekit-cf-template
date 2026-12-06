import {
	type Node,
	type Report,
	attrValues,
	isHtml,
	isShorthand,
	kid,
	kids,
	programs,
	str
} from './ast';

interface AppContext {
	source: string;
	root: Node;
	report: Report;
}

const UI_HOME = 'packages/ui is the home of every visible element';
const PRIMITIVE = 'add a primitive to @template/ui.';
const RESTRICTED: [string[], string][] = [
	[['button'], 'use Button.'],
	[['label'], 'use Label.'],
	[['select'], `use a Select primitive or ${PRIMITIVE}`],
	[['textarea'], 'use Textarea.'],
	[['dialog'], 'use Dialog.'],
	[['table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'], PRIMITIVE],
	[['progress'], PRIMITIVE],
	[['kbd'], PRIMITIVE],
	[['svg'], 'use a @lucide/svelte icon or a @template/ui component.']
];
const RAW_INPUT = `${UI_HOME}: use Input; a raw <input> is only for type="hidden".`;

export function appRules(c: AppContext, el: Node) {
	if (!isHtml(el)) return;
	const name = str(el, 'name') ?? '';
	for (const [names, message] of RESTRICTED)
		if (names.includes(name)) c.report('no-restricted-html-elements', el, `${UI_HOME}: ${message}`);
	for (const a of kids(el, 'attributes')) {
		if (a.type === 'StyleDirective')
			c.report('no-inline-styles', a, 'Found disallowed style directive.');
		if (a.type === 'Attribute' && str(a, 'name') === 'style' && !isShorthand(a, c.source))
			c.report('no-inline-styles', a, 'Found disallowed style attribute.');
	}
	const hidden = kids(el, 'attributes').some(
		(a) =>
			a.type === 'Attribute' &&
			str(a, 'name') === 'type' &&
			attrValues(a).some((v) => v.type === 'Text' && str(v, 'data') === 'hidden')
	);
	if (name === 'input' && !hidden) c.report('no-restricted-syntax', el, RAW_INPUT);
}

export function appImports(c: AppContext) {
	for (const program of programs(c.root))
		for (const st of kids(program, 'body')) {
			const from = st.type === 'ImportDeclaration' ? kid(st, 'source')?.['value'] : undefined;
			if (typeof from === 'string' && (from === 'bits-ui' || from.startsWith('bits-ui/')))
				c.report(
					'no-restricted-imports',
					st,
					'bits-ui is wrapped by @template/ui - import the primitive from there.'
				);
		}
}
