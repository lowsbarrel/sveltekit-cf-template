<script lang="ts">
	import { onMount } from 'svelte';
	import FormSubmit from '#lib/components/FormSubmit.svelte';
	import Input from '@template/ui/components/ui/Input.svelte';
	import Label from '@template/ui/components/ui/Label.svelte';
	import * as m from '#lib/paraglide/messages.js';

	const id = $props.id();
	let email = $state('');
	let captchaToken = $state('');
	let siteKey = $state<string | null>(null);
	let ready = $state(false);
	let busy = $state(false);
	let done = $state(false);
	let error = $state<string | null>(null);

	onMount(async () => {
		try {
			const res = await fetch('/api/newsletter/subscribe');
			const data = (await res.json()) as { turnstileSiteKey: string | null };
			siteKey = data.turnstileSiteKey;
		} catch {
			siteKey = null;
		} finally {
			ready = true;
		}
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			const res = await fetch('/api/newsletter/subscribe', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, turnstileToken: captchaToken || undefined })
			});
			if (!res.ok) {
				error = m.newsletter_error();
				return;
			}
			done = true;
		} catch {
			error = m.newsletter_error();
		} finally {
			busy = false;
		}
	}
</script>

{#if done}
	<p role="status" class="text-sm text-muted-foreground">{m.newsletter_success()}</p>
{:else}
	<form onsubmit={submit} class="space-y-4">
		<div class="text-left">
			<Label for={id} class="mb-1.5 block">{m.newsletter_email_label()}</Label>
			<Input {id} type="email" autocomplete="email" bind:value={email} required />
		</div>

		<FormSubmit {siteKey} bind:token={captchaToken} {error} disabled={busy || !ready}>
			{m.newsletter_submit()}
		</FormSubmit>
	</form>
{/if}
