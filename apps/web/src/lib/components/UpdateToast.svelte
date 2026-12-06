<script lang="ts">
	import { updated } from '$app/state';
	import Button from '@template/ui/components/ui/Button.svelte';
	import * as m from '#lib/paraglide/messages.js';
</script>

{#if updated.current}
	<div
		role="alert"
		class="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-border bg-background/95 px-4 py-2 text-sm shadow-lg backdrop-blur"
	>
		<span class="text-muted-foreground">{m.update_available_message()}</span>
		<Button type="button" size="sm" class="rounded-full" onclick={() => location.reload()}>
			{m.update_available_action()}
		</Button>
	</div>
{/if}
