<script lang="ts">
	import { Progress } from 'bits-ui';
	import { cn } from '@template/ui/utils/cn.js';

	let {
		value,
		max = 100,
		label,
		class: className
	}: { value: number; max?: number; label: string; class?: string } = $props();
</script>

<Progress.Root
	{value}
	{max}
	aria-label={label}
	class={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}
>
	<div
		class="h-full rounded-full bg-primary-600 transition-all"
		style="width:{(value / max) * 100}%"
	></div>
</Progress.Root>
