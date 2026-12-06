<script lang="ts">
	import { authClient } from '#lib/auth-client.js';
	import Button from '@template/ui/components/ui/Button.svelte';
	import GoogleLogo from '@template/ui/components/ui/GoogleLogo.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { callbackURL = '/app' }: { callbackURL?: string } = $props();

	let busy = $state(false);
	let error = $state<string | null>(null);

	async function google() {
		busy = true;
		error = null;
		const result = await authClient.signIn.social({ provider: 'google', callbackURL });
		if (result?.error) {
			busy = false;
			error = result.error.message ?? m.error_generic();
		}
	}
</script>

<div class="space-y-3">
	<Button type="button" variant="outline" class="w-full gap-3" onclick={google} disabled={busy}>
		<GoogleLogo />
		{m.continue_with_google()}
	</Button>

	{#if error}
		<p role="alert" class="text-sm text-destructive">{error}</p>
	{/if}

	<div class="flex items-center gap-3 text-xs text-muted-foreground/70">
		<span class="h-px flex-1 bg-border"></span>
		{m.or()}
		<span class="h-px flex-1 bg-border"></span>
	</div>
</div>
