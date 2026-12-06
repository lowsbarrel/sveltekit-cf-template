import {
	type Node,
	type Report,
	ELEMENTS,
	attrValues,
	findAttr,
	hasShorthand,
	isShorthand,
	kid,
	kids,
	sameTokens,
	staticValue,
	str,
	stringConstant,
	walk
} from './ast';
import { appImports, appRules } from './apps';
import { formReset } from './forms';
import type { Analysis } from './scope';
import { styleRules } from './style';

export interface Context {
	source: string;
	root: Node;
	parent: WeakMap<Node, Node>;
	scope: Analysis;
	report: Report;
}

const SPECIAL = new Set(['head', 'body', 'window', 'document', 'element', 'options']);
const BUTTON_TYPES = new Set(['button', 'submit', 'reset']);
const EVENT_BASES =
	'copy cut paste compositionend compositionstart compositionupdate focus focusin focusout blur change beforeinput input reset submit invalid formdata load error beforetoggle toggle contentvisibilityautostatechange keydown keypress keyup abort canplay canplaythrough cuechange durationchange emptied encrypted ended loadeddata loadedmetadata loadstart pause play playing progress ratechange seeked seeking stalled suspend timeupdate volumechange waiting auxclick click contextmenu dblclick drag dragend dragenter dragexit dragleave dragover dragstart drop mousedown mouseenter mouseleave mousemove mouseout mouseover mouseup select selectionchange selectstart touchcancel touchend touchmove touchstart gotpointercapture pointercancel pointerdown pointerenter pointerleave pointermove pointerout pointerover pointerup lostpointercapture gamepadconnected gamepaddisconnected scroll scrollend resize wheel animationstart animationend animationiteration transitionstart transitionrun transitionend transitioncancel outrostart outroend introstart introend message messageerror visibilitychange beforematch cancel close fullscreenchange fullscreenerror';
const NO_CAPTURE = new Set(['mouseenter', 'mouseleave', 'gamepadconnected', 'gamepaddisconnected']);
const EVENT_NAMES = new Set(
	EVENT_BASES.split(' ').flatMap((b) =>
		NO_CAPTURE.has(b) ? [`on${b}`] : [`on${b}`, `on${b}capture`]
	)
);
const HANDLER_PHRASE: Record<string, string> = {
	ObjectExpression: 'object',
	ArrayExpression: 'array',
	ClassExpression: 'class',
	TemplateLiteral: 'string value'
};
const TEXT_PHRASE: Record<string, string> = {
	ObjectExpression: 'object',
	ArrayExpression: 'array',
	ArrowFunctionExpression: 'function',
	FunctionExpression: 'function',
	ClassExpression: 'class'
};

const splitBy = (op: string, n: Node): Node[] =>
	n.type === 'LogicalExpression' && n['operator'] === op
		? [...splitBy(op, kid(n, 'left') ?? n), ...splitBy(op, kid(n, 'right') ?? n)]
		: [n];

function dupeElseIf(c: Context, node: Node) {
	const equal = (a: Node, b: Node): boolean => {
		if (a.type !== b.type) return false;
		const [al, ar, bl, br] = [kid(a, 'left'), kid(a, 'right'), kid(b, 'left'), kid(b, 'right')];
		const op = a['operator'];
		const logical = a.type === 'LogicalExpression' && (op === '||' || op === '&&');
		if (logical && op === b['operator'] && al && ar && bl && br)
			return (equal(al, bl) && equal(ar, br)) || (equal(al, br) && equal(ar, bl));
		return sameTokens(c.source, a, b);
	};
	const orOperands = (n: Node) => splitBy('||', n).map((o) => splitBy('&&', o));
	const test = kid(node, 'test');
	if (!test) return;
	const isAnd = test.type === 'LogicalExpression' && test['operator'] === '&&';
	const list = (isAnd ? [...splitBy('&&', test), test] : [test]).map((n) => ({
		node: n,
		operands: orOperands(n)
	}));
	for (let target = node; ;) {
		const fragment = c.parent.get(target);
		const owner = fragment && c.parent.get(fragment);
		if (owner?.type !== 'IfBlock' || kid(owner, 'alternate') !== fragment) return;
		target = owner;
		const current = orOperands(kid(owner, 'test') ?? owner);
		for (const cond of list) {
			cond.operands = cond.operands.filter(
				(or) => !current.some((cur) => cur.every((a) => or.some((b) => equal(a, b))))
			);
			if (cond.operands.length > 0) continue;
			c.report(
				'no-dupe-else-if-blocks',
				cond.node,
				'This branch can never execute. Its condition is a duplicate or covered by previous conditions in the `{#if}` / `{:else if}` chain.'
			);
			return;
		}
	}
}

function notFunctionHandler(c: Context, expr: Node | undefined) {
	if (!expr) return;
	const visited = new Set<Node>();
	let root = expr;
	while (root.type === 'Identifier' && !visited.has(root)) {
		visited.add(root);
		const v = c.scope.resolved.get(root);
		const id = v?.ids.length === 1 ? v.ids[0] : undefined;
		let decl = id && c.parent.get(id);
		while (decl && /Pattern|Property|RestElement/.test(decl.type)) decl = c.parent.get(decl);
		const init = decl?.type === 'VariableDeclarator' ? kid(decl, 'init') : undefined;
		if (!decl || !init || c.parent.get(decl)?.['kind'] !== 'const') break;
		root = init;
	}
	const value = root['value'];
	const literal =
		'regex' in root
			? 'regex value'
			: 'bigint' in root
				? 'bigint value'
				: value === null
					? undefined
					: `${typeof value} value`;
	const phrase = root.type === 'Literal' ? literal : HANDLER_PHRASE[root.type];
	if (phrase) c.report('no-not-function-handler', expr, `Unexpected ${phrase} in event handler.`);
}

function dupeDirectives(c: Context, el: Node, type: string, rule: string, label: string) {
	const groups = new Map<string, { expr: Node | undefined; nodes: Node[] }[]>();
	for (const a of kids(el, 'attributes')) {
		if (a.type !== type) continue;
		const key = str(a, 'name') ?? '';
		const expr = kid(a, 'expression');
		const list = groups.get(key) ?? [];
		groups.set(key, list);
		const same = list.find((g) =>
			!g.expr || !expr ? g.expr === expr : sameTokens(c.source, g.expr, expr)
		);
		if (same) same.nodes.push(a);
		else list.push({ expr, nodes: [a] });
	}
	const dupes = [...groups].flatMap(([key, list]) =>
		list.flatMap(({ nodes }) => (nodes.length > 1 ? nodes.map((n) => ({ key, n, nodes })) : []))
	);
	for (const { key, n, nodes } of dupes) {
		const other = nodes[0] === n ? nodes[1] : nodes[0];
		const line = c.source.slice(0, other?.start ?? 0).split('\n').length;
		const message = `This \`${label}${key}\` directive is the same and duplicate directives in L${line}.`;
		c.report(rule, n, message);
	}
}

function buttonType(c: Context, el: Node) {
	const { source, report } = c;
	const type = findAttr(el, 'type', source);
	const value = type && staticValue(type);
	const attrs = kids(el, 'attributes');
	if (type && attrValues(type).length === 0)
		report('button-has-type', type, 'A value must be set for button type attribute.');
	else if (type && typeof value === 'string' && !BUTTON_TYPES.has(value))
		report('button-has-type', type, `${value} is an invalid value for button type attribute.`);
	else if (
		!type &&
		!attrs.some((a) => a.type === 'BindDirective' && str(a, 'name') === 'type') &&
		!hasShorthand(el, 'type', source) &&
		!attrs.some((a) => a.type === 'SpreadAttribute')
	)
		report('button-has-type', el, 'Missing an explicit type attribute for button.');
}

function checkableInput(c: Context, el: Node) {
	const attrs = kids(el, 'attributes');
	const type = attrs.find(
		(a) =>
			a.type === 'Attribute' &&
			!isShorthand(a, c.source) &&
			str(a, 'name')?.toLowerCase() === 'type'
	);
	const visited = new Set<Node>();
	const constInit = (id: Node) => {
		const v = visited.has(id) ? undefined : c.scope.resolved.get(id);
		visited.add(id);
		const first = v?.ids.length === 1 ? v.ids[0] : undefined;
		const decl = first && c.parent.get(first);
		if (!v || decl?.type !== 'VariableDeclarator' || kid(decl, 'id') !== first) return undefined;
		const readOnly = v.refs.every((r) => (r.id === first ? r.write : !r.write));
		return c.parent.get(decl)?.['kind'] === 'const' || readOnly ? kid(decl, 'init') : undefined;
	};
	const [v, extra] = type ? attrValues(type) : [];
	const expr = v && kid(v, 'expression');
	const text = v?.type === 'Text' ? str(v, 'data') : expr && stringConstant(expr, constInit);
	const kind = !v || extra ? undefined : text?.toLowerCase();
	const bind = attrs.find((a) => a.type === 'BindDirective' && str(a, 'name') === 'value');
	const rule = 'no-bind-value-on-checkable-inputs';
	if (bind && kind === 'checkbox')
		c.report(
			rule,
			bind,
			'`bind:value` does not work on checkbox inputs. Did you mean `bind:checked` or `bind:group`?'
		);
	if (bind && kind === 'radio')
		c.report(rule, bind, '`bind:value` does not work on radio inputs. Did you mean `bind:group`?');
}

function targetBlank(c: Context, el: Node, a: Node) {
	const { source } = c;
	if (str(a, 'name') !== 'target' || staticValue(a) !== '_blank') return;
	const rel = findAttr(el, 'rel', source);
	const tags = new Set(
		(rel ? attrValues(rel) : []).flatMap((v) =>
			v.type === 'Text' ? (str(v, 'data') ?? '').toLowerCase().split(' ') : []
		)
	);
	if (tags.has('noopener') && tags.has('noreferrer')) return;
	const attrs = kids(el, 'attributes');
	const external = attrs.some((h) => {
		const first =
			h.type === 'Attribute' && str(h, 'name') === 'href' ? attrValues(h)[0] : undefined;
		return first?.type === 'Text' && /^(?:\w+:|\/\/)/.test(str(first, 'data') ?? '');
	});
	const href = findAttr(el, 'href', source);
	const dynamic = href
		? attrValues(href).some((v) => v.type === 'ExpressionTag')
		: hasShorthand(el, 'href', source) ||
			attrs.some((b) => b.type === 'BindDirective' && str(b, 'name') === 'href');
	if (external || dynamic)
		c.report(
			'no-target-blank',
			a,
			'Using target="_blank" without rel="noopener noreferrer" is a security risk.'
		);
}

function attribute(c: Context, el: Node, a: Node) {
	const aName = str(a, 'name') ?? '';
	const values = attrValues(a);
	const only = values.length === 1 ? kid(values[0] ?? a, 'expression') : undefined;
	const expr = kid(a, 'expression');
	const plain = a.type === 'Attribute' && !isShorthand(a, c.source);
	const sameName = (n: Node | undefined) => n?.type === 'Identifier' && str(n, 'name') === aName;
	if (plain) targetBlank(c, el, a);
	if (plain && sameName(only)) c.report('shorthand-attribute', a, 'Expected shorthand attribute.');
	if (plain && EVENT_NAMES.has(aName))
		for (const v of values) notFunctionHandler(c, kid(v, 'expression'));
	const directive = a.type === 'BindDirective' || a.type === 'ClassDirective';
	const style = a.type === 'StyleDirective' && sameName(only);
	if (((directive && sameName(expr)) || style) && !isShorthand(a, c.source))
		c.report('shorthand-directive', a, 'Expected shorthand directive.');
	if (a.type === 'OnDirective') notFunctionHandler(c, expr);
}

function element(c: Context, el: Node, app: boolean) {
	const name = str(el, 'name') ?? '';
	const regular = el.type === 'RegularElement';
	if (regular && name === 'button') buttonType(c, el);
	if (regular && name === 'input') checkableInput(c, el);
	if (regular && name === 'form') formReset(c, el);
	if (regular && SPECIAL.has(name))
		c.report(
			'no-raw-special-elements',
			el,
			`Special ${name} element is deprecated in v5, use svelte:${name} instead.`
		);
	for (const a of kids(el, 'attributes')) attribute(c, el, a);
	dupeDirectives(c, el, 'OnDirective', 'no-dupe-on-directives', 'on:');
	dupeDirectives(c, el, 'UseDirective', 'no-dupe-use-directives', 'use:');
	styleRules(el, c.source, c.report);
	if (app) appRules(c, el);
}

function mustache(c: Context, tag: Node, owner: Node | undefined) {
	const expr = kid(tag, 'expression');
	if (!expr || (owner?.type === 'Attribute' && isShorthand(owner, c.source))) return;
	const phrase = TEXT_PHRASE[expr.type];
	const single = owner?.type === 'Attribute' && attrValues(owner).length === 1;
	if (phrase && !single)
		c.report(
			'no-object-in-text-mustaches',
			tag,
			`Unexpected ${phrase} in text mustache interpolation.`
		);
	if (tag.type === 'HtmlTag') return;
	const isString = expr.type === 'Literal' && typeof expr['value'] === 'string';
	const isTemplate = expr.type === 'TemplateLiteral' && kids(expr, 'expressions').length === 0;
	const raw = c.source.slice(expr.start + 1, expr.end - 1);
	if (!isString && !isTemplate) return;
	if ((isTemplate && /[\n\r]/.test(raw)) || raw.includes('{')) return;
	c.report(
		'no-useless-mustaches',
		tag,
		'Unexpected mustache interpolation with a string literal value.'
	);
}

function eachBlock(c: Context, n: Node) {
	const key = kid(n, 'key');
	if (kid(n, 'context') && !key) c.report('require-each-key', n, 'Each block should have a key');
	if (!key) return;
	const own = [...(c.scope.scopeOf.get(n)?.vars.values() ?? [])];
	if (own.some((v) => v.refs.some((r) => key.start <= r.id.start && r.id.end <= key.end))) return;
	c.report(
		'valid-each-key',
		key,
		'Expected key to use the variables which are defined by the `{#each}` block.'
	);
}

export function templateRules(c: Context, app: boolean) {
	if (app) appImports(c);
	walk(kid(c.root, 'fragment') ?? c.root, (n, owner) => {
		if (ELEMENTS[n.type]) element(c, n, app);
		else if (n.type === 'ExpressionTag' || n.type === 'HtmlTag') mustache(c, n, owner);
		if (n.type === 'HtmlTag') c.report('no-at-html-tags', n, '`{@html}` can lead to XSS attack.');
		else if (n.type === 'DebugTag') c.report('no-at-debug-tags', n, 'Unexpected `{@debug}`.');
		else if (n.type === 'IfBlock') dupeElseIf(c, n);
		else if (n.type === 'EachBlock') eachBlock(c, n);
		else if (n.type === 'SnippetBlock') {
			const el = owner && c.parent.get(owner);
			const id = kid(n, 'expression');
			const useless = id && str(id, 'name') === 'children' && kids(n, 'parameters').length === 0;
			if (el && ELEMENTS[el.type] && useless)
				c.report('no-useless-children-snippet', n, 'Found an unnecessary children snippet.');
		}
	});
}
