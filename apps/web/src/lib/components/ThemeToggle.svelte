<script lang="ts">
	import { Check, Monitor, Moon, Sun } from '@lucide/svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import Popover from '@template/ui/components/ui/Popover.svelte';
	import { getTheme, setTheme, watchSystemTheme, type Theme } from '#lib/theme.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	watchSystemTheme();

	let open = $state(false);

	const options: { value: Theme; label: () => string; icon: typeof Sun }[] = [
		{ value: 'light', label: m.theme_light, icon: Sun },
		{ value: 'dark', label: m.theme_dark, icon: Moon },
		{ value: 'system', label: m.theme_system, icon: Monitor }
	];

	const active = $derived(getTheme());

	function choose(value: Theme) {
		setTheme(value);
		open = false;
	}
</script>

<Popover bind:open label={m.theme_toggle()} class="w-40 py-1">
	{#snippet trigger()}
		{#if active === 'light'}
			<Sun class="h-5 w-5" aria-hidden="true" />
		{:else if active === 'dark'}
			<Moon class="h-5 w-5" aria-hidden="true" />
		{:else}
			<Monitor class="h-5 w-5" aria-hidden="true" />
		{/if}
	{/snippet}
	{#each options as option (option.value)}
		<Button type="button" variant="item" onclick={() => choose(option.value)}>
			<span class="flex items-center gap-2">
				<option.icon class="h-4 w-4" aria-hidden="true" />
				{option.label()}
			</span>
			{#if active === option.value}
				<Check class="h-4 w-4 shrink-0 text-link" aria-hidden="true" />
			{/if}
		</Button>
	{/each}
</Popover>
