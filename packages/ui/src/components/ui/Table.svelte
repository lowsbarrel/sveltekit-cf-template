<script lang="ts">
	import { cn } from '@template/ui/utils/cn.js';

	let {
		columns,
		rows,
		class: className
	}: {
		columns: { label: string; class?: string }[];
		rows: string[][];
		class?: string;
	} = $props();
</script>

<div class={cn('overflow-x-auto', className)}>
	<table class="w-full text-left text-sm">
		<thead class="border-b border-input">
			<tr>
				{#each columns as column (column.label)}
					<th class="py-2 pr-4 font-semibold last:pr-0">{column.label}</th>
				{/each}
			</tr>
		</thead>
		<tbody class="divide-y divide-border">
			{#each rows as row, r (r)}
				<tr>
					{#each row as cell, c (c)}
						<td class={cn('py-2 pr-4 text-muted-foreground last:pr-0', columns[c]?.class)}>
							{cell}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
