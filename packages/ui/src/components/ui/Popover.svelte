<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Popover } from 'bits-ui';
	import { cn } from '@template/ui/utils/cn.js';
	import {
		buttonBase,
		buttonSizes,
		buttonVariants,
		type ButtonSize,
		type ButtonVariant
	} from './Button.svelte';

	let {
		open = $bindable(false),
		label,
		trigger,
		children,
		variant = 'ghost',
		size = 'icon',
		align = 'end',
		triggerClass,
		class: className
	}: {
		open?: boolean;
		label?: string;
		trigger: Snippet;
		children: Snippet;
		variant?: ButtonVariant;
		size?: ButtonSize;
		align?: 'start' | 'center' | 'end';
		triggerClass?: string;
		class?: string;
	} = $props();
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		aria-label={label}
		class={cn(buttonBase, buttonVariants[variant], buttonSizes[size], triggerClass)}
	>
		{@render trigger()}
	</Popover.Trigger>
	<Popover.Content
		{align}
		sideOffset={8}
		class={cn(
			'z-20 w-56 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg focus-visible:outline-none',
			className
		)}
	>
		{@render children()}
	</Popover.Content>
</Popover.Root>
