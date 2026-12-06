<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import FormSubmit from '#lib/components/FormSubmit.svelte';
	import Seo from '#lib/components/seo/Seo.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import Field from './Field.svelte';

	let {
		title,
		sentMessage,
		submitLabel,
		siteKey = null,
		send,
		children
	}: {
		title: string;
		sentMessage: string;
		submitLabel: string;
		siteKey?: string | null;
		send: (email: string, captchaToken: string) => Promise<unknown>;
		children: Snippet;
	} = $props();

	let email = $state('');
	let captchaToken = $state('');
	let sent = $state(false);
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		await send(email, captchaToken);
		busy = false;
		sent = true;
	}
</script>

<Seo {title} noindex />

<div class="space-y-6">
	<h1 class="text-2xl font-semibold">{title}</h1>

	{#if sent}
		<p role="status" class="text-sm text-muted-foreground">{sentMessage}</p>
	{:else}
		{@render children()}

		<form onsubmit={submit} class="space-y-4">
			<Field
				id="email"
				label={m.email()}
				type="email"
				autocomplete="email"
				bind:value={email}
				required
			/>

			<FormSubmit {siteKey} bind:token={captchaToken} disabled={busy}>{submitLabel}</FormSubmit>
		</form>
	{/if}

	<a href={resolve('login')} class="block text-sm text-link underline hover:text-link/80"
		>{m.back_to_sign_in()}</a
	>
</div>
