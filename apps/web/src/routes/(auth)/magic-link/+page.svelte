<script lang="ts">
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.js';
	import * as m from '#lib/paraglide/messages.js';
	import EmailRequest from '../EmailRequest.svelte';

	const linkError = $derived(page.url.searchParams.get('error'));
</script>

<EmailRequest
	title={m.magic_link_title()}
	sentMessage={m.magic_link_sent()}
	submitLabel={m.magic_link_send()}
	send={(email) =>
		authClient.signIn.magicLink({
			email,
			callbackURL: '/app',
			errorCallbackURL: '/magic-link?error=expired'
		})}
>
	{#if linkError}
		<p role="alert" class="text-sm text-destructive">{m.magic_link_invalid()}</p>
	{/if}
	<p class="text-sm text-muted-foreground">{m.magic_link_body()}</p>
</EmailRequest>
