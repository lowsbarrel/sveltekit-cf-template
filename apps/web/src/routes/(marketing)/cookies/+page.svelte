<script lang="ts">
	import Table from '@template/ui/components/ui/Table.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import LegalDocument, { type Section } from '../LegalDocument.svelte';

	const lastUpdated = '2026-07-14';

	const cookies = [
		{
			name: '__Secure-better-auth.session_token',
			purpose: 'Keeps you signed in. Without it, every page load would sign you out.',
			duration: '7 days',
			category: 'Strictly necessary'
		},
		{
			name: 'PARAGLIDE_LOCALE',
			purpose: 'Remembers the language you chose, so the site stays in it.',
			duration: '400 days',
			category: 'Strictly necessary (functional)'
		}
	];

	const sections: Section[] = [
		{
			heading: 'What cookies we set',
			body: [
				'We set two cookies. Both are strictly necessary to provide a service you have asked for: one keeps you signed in, the other remembers your language. They are listed in the table below.',
				'Over HTTPS the session cookie carries the __Secure- prefix and is HttpOnly and SameSite=Lax - it cannot be read by JavaScript and is not sent on cross-site requests. The language cookie is readable by JavaScript because the page needs it to render in your language.'
			]
		},
		{
			heading: 'Analytics and consent',
			body: [
				'Under the ePrivacy Directive and the GDPR, the two strictly-necessary cookies above do not require consent.',
				'If analytics is enabled, we use PostHog to understand how the product is used. It loads - and sets its cookies - only after you accept the consent banner; decline and nothing analytics-related runs. Clear the consent cookie to be asked again.'
			]
		},
		{
			heading: 'Controlling cookies',
			body: [
				'You can delete or block cookies in your browser settings. Blocking the session cookie will prevent you from signing in - the Service cannot work without it.'
			]
		},
		{
			heading: 'Contact',
			body: ['Questions about this page: [privacy@yourdomain].']
		}
	];
</script>

<LegalDocument
	title={m.cookies_title()}
	description={m.cookies_meta_description()}
	{lastUpdated}
	{sections}
>
	<section class="space-y-3">
		<h2 class="text-lg font-semibold">{m.cookies_table()}</h2>
		<Table
			columns={[
				{ label: 'Name', class: 'font-mono text-xs break-all text-foreground' },
				{ label: 'Purpose' },
				{ label: 'Duration', class: 'whitespace-nowrap' },
				{ label: 'Category' }
			]}
			rows={cookies.map((c) => [c.name, c.purpose, c.duration, c.category])}
		/>
	</section>
</LegalDocument>
