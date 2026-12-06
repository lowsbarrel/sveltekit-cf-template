<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.js';
	import FormSubmit from '#lib/components/FormSubmit.svelte';
	import Seo from '#lib/components/seo/Seo.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import Field from '../Field.svelte';

	const token = $derived(page.url.searchParams.get('token'));
	const linkError = $derived(page.url.searchParams.get('error'));

	let password = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!token) return;
		busy = true;
		error = null;
		const result = await authClient.resetPassword({ newPassword: password, token });
		busy = false;
		if (result.error) {
			error = result.error.message ?? m.error_generic();
			return;
		}
		await goto(resolve('login'));
	}
</script>

<Seo title={m.reset_password_title()} noindex />

<div class="space-y-6">
	<h1 class="text-2xl font-semibold">{m.reset_password_title()}</h1>

	{#if !token || linkError}
		<p role="alert" class="text-sm text-destructive">{m.reset_link_invalid()}</p>
		<a
			href={resolve('forgot-password')}
			class="block text-sm text-link underline hover:text-link/80"
		>
			{m.forgot_password()}
		</a>
	{:else}
		<form onsubmit={submit} class="space-y-4">
			<Field
				id="password"
				label={m.new_password()}
				type="password"
				autocomplete="new-password"
				bind:value={password}
				required
				minlength={8}
			/>

			<FormSubmit {error} disabled={busy}>{m.update_password()}</FormSubmit>
		</form>
	{/if}

	<a href={resolve('login')} class="block text-sm text-link underline hover:text-link/80"
		>{m.back_to_sign_in()}</a
	>
</div>
