import type { CompilerOptions } from '@inlang/paraglide-js';

export const paraglideOptions = {
	strategy: ['cookie', 'preferredLanguage', 'baseLocale']
} satisfies Pick<CompilerOptions, 'strategy'>;
