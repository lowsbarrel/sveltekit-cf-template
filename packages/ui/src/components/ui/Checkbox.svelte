<script lang="ts">
	import { Checkbox, type CheckboxRootProps } from 'bits-ui';
	import { Check } from '@lucide/svelte';
	import { cn } from '@template/ui/utils/cn.js';

	let {
		checked = $bindable(false),
		ref = $bindable(null),
		class: className,
		...rest
	}: Omit<CheckboxRootProps, 'children' | 'child'> = $props();
</script>

<Checkbox.Root
	bind:checked
	bind:ref
	class={cn(
		'peer flex h-4 w-4 shrink-0 items-center justify-center rounded border border-input bg-background text-white transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary-600 data-[state=checked]:bg-primary-600',
		className
	)}
	{...rest}
>
	{#snippet children({ checked })}
		{#if checked}
			<Check class="h-3 w-3" strokeWidth={3} aria-hidden="true" />
		{/if}
	{/snippet}
</Checkbox.Root>
