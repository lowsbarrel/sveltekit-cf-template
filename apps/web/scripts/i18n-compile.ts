import { compile } from '@inlang/paraglide-js';
import { paraglideOptions } from '../paraglide.config.js';

await compile({
	project: './project.inlang',
	outdir: './src/lib/paraglide',
	...paraglideOptions
});
