<script lang="ts">
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import { cn } from '@template/ui/utils/cn.js';

	let {
		value = $bindable(),
		options,
		class: className,
		...rest
	}: HTMLSelectAttributes & { options: { value: string; label: string }[] } = $props();
</script>

<select
	bind:value
	class={cn(
		'flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
		className
	)}
	{...rest}
>
	{#each options as option (option.value)}
		<option value={option.value}>{option.label}</option>
	{/each}
</select>
