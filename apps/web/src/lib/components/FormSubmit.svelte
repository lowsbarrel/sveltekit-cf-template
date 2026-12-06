<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import Turnstile from '#lib/components/Turnstile.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';

	let {
		siteKey = null,
		token = $bindable(''),
		error = null,
		disabled,
		children
	}: {
		siteKey?: string | null;
		token?: string;
		error?: string | null;
		disabled: boolean;
		children: Snippet;
	} = $props();

	let hydrated = $state(false);
	onMount(() => (hydrated = true));
</script>

{#if siteKey}
	<Turnstile {siteKey} bind:token />
{/if}

{#if error}
	<p role="alert" class="text-sm text-destructive">{error}</p>
{/if}

<Button type="submit" class="w-full" disabled={disabled || !hydrated || (!!siteKey && !token)}>
	{@render children()}
</Button>
