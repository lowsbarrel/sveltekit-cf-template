import { catalogRule } from './catalog';
import { designRule } from './check-design';
import { i18nRule } from './check-i18n';
import type { Rule } from './lib/context';
import {
	barrelRule,
	configCommentsRule,
	configJsRule,
	dashRule,
	htmlRule,
	isolateDbRule,
	jsonLdRule,
	lockfileRule,
	sMaxageRule,
	selfFetchRule
} from './repo-rules';
import { sourceSizeRule } from './source-size';

export const RULES: Record<string, Rule> = {
	'isolate-db': isolateDbRule,
	lockfile: lockfileRule,
	's-maxage': sMaxageRule,
	'json-ld': jsonLdRule,
	html: htmlRule,
	barrels: barrelRule,
	'self-fetch': selfFetchRule,
	dashes: dashRule,
	'config-comments': configCommentsRule,
	'config-js': configJsRule,
	'source-size': sourceSizeRule,
	design: designRule,
	i18n: i18nRule,
	catalog: catalogRule
};
