<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { authClient, captchaHeaders } from '#lib/auth-client.js';
	import FormSubmit from '#lib/components/FormSubmit.svelte';
	import Seo from '#lib/components/seo/Seo.svelte';
	import { safeNext, withNext } from '#lib/utils/redirect.js';
	import * as m from '#lib/paraglide/messages.js';
	import Credentials from '../Credentials.svelte';
	import Field from '../Field.svelte';
	import SocialSignIn from '../SocialSignIn.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const next = $derived(safeNext(page.url.searchParams.get('next')));
	const loginHref = $derived(withNext(resolve('login'), next));
	const verifyCallback = $derived(withNext('/verify-email', next));

	let name = $state('');
	let email = $state('');
	let password = $state('');
	let captchaToken = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);
	let awaitingVerification = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		const result = await authClient.signUp.email(
			{ name, email, password, callbackURL: verifyCallback },
			captchaHeaders(captchaToken)
		);
		busy = false;
		if (result.error) {
			error = result.error.message ?? m.error_generic();
			return;
		}

		if (data.methods.email) {
			awaitingVerification = true;
			return;
		}
		await goto(next, { refreshAll: true });
	}
</script>

<Seo title={m.sign_up()} noindex />

<div class="space-y-6">
	<h1 class="text-2xl font-semibold">{m.create_account()}</h1>

	{#if awaitingVerification}
		<p role="status" class="text-sm text-muted-foreground">{m.verify_email_sent({ email })}</p>

		<a href={resolve('login')} class="block text-sm text-link underline hover:text-link/80"
			>{m.back_to_sign_in()}</a
		>
	{:else}
		{#if data.methods.google}
			<SocialSignIn callbackURL={next} />
		{/if}

		<form onsubmit={submit} class="space-y-4">
			<Field id="name" label={m.name()} autocomplete="name" bind:value={name} required />
			<Credentials bind:email bind:password isNew />

			<FormSubmit siteKey={data.turnstileSiteKey} bind:token={captchaToken} {error} disabled={busy}
				>{m.sign_up()}</FormSubmit
			>
		</form>

		<a href={loginHref} class="block text-sm text-link underline hover:text-link/80">
			{m.have_account()}
		</a>
	{/if}
</div>
