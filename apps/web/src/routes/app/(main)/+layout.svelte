<script lang="ts">
	import {
		Check,
		ChevronsUpDown,
		CreditCard,
		LayoutDashboard,
		LogOut,
		Menu,
		Settings,
		StickyNote,
		Users
	} from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { resetAnalytics } from '#lib/analytics.js';
	import { authClient } from '#lib/auth-client.js';
	import Avatar from '@template/ui/components/ui/Avatar.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import Popover from '@template/ui/components/ui/Popover.svelte';
	import NotificationBell from '#lib/components/notifications/NotificationBell.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import Toasts from '#lib/components/Toasts.svelte';
	import { connectNotifications, disconnectNotifications } from '#lib/notifications.svelte.js';
	import { showError } from '#lib/toasts.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let menuOpen = $state(false);
	let userMenuOpen = $state(false);
	let orgMenuOpen = $state(false);

	onMount(() => {
		connectNotifications();
		return () => disconnectNotifications();
	});

	async function switchOrg(id: string) {
		orgMenuOpen = false;
		if (id === data.org.id) return;
		const res = await authClient.organization.setActive({ organizationId: id });
		if (res.error) showError(res.error.message ?? m.error_generic());
		await refreshAll();
	}

	const links = [
		{
			href: resolve('app'),
			label: m.nav_dashboard(),
			icon: LayoutDashboard,
			exact: true
		},

		{
			href: resolve('app/notes'),
			label: m.nav_notes(),
			icon: StickyNote,
			exact: false
		},

		{
			href: resolve('app/team'),
			label: m.nav_team(),
			icon: Users,
			exact: false
		},

		{
			href: resolve('app/billing'),
			label: m.nav_billing(),
			icon: CreditCard,
			exact: false
		}
	];

	function isActive(href: string, exact: boolean) {
		return exact ? page.url.pathname === href : page.url.pathname.startsWith(href);
	}

	async function signOut() {
		resetAnalytics();
		await authClient.signOut();
		await goto(resolve(''), { refreshAll: true });
	}
</script>

<div class="min-h-dvh bg-muted/50">
	<header class="border-b border-border bg-card">
		<div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
			<div class="flex items-center gap-6">
				{#if data.orgs.length > 1}
					<Popover
						bind:open={orgMenuOpen}
						size="inline"
						align="start"
						triggerClass="gap-1 px-1 text-base font-semibold text-foreground hover:bg-muted/50"
						class="bg-card py-1"
					>
						{#snippet trigger()}
							<span class="max-w-[38vw] truncate sm:max-w-none">{data.org.name}</span>
							<ChevronsUpDown class="h-4 w-4 shrink-0 text-muted-foreground/70" />
						{/snippet}
						{#each data.orgs as o (o.id)}
							<Button type="button" variant="item" onclick={() => switchOrg(o.id)}>
								<span class="truncate">{o.name}</span>
								{#if o.id === data.org.id}
									<Check class="h-4 w-4 shrink-0 text-link" />
								{/if}
							</Button>
						{/each}
					</Popover>
				{:else}
					<a href={resolve('app')} class="max-w-[40vw] truncate font-semibold sm:max-w-none"
						>{data.org.name}</a
					>
				{/if}
				<nav class="hidden items-center gap-1 md:flex">
					{#each links as link (link.href)}
						<a
							href={link.href}
							aria-current={isActive(link.href, link.exact) ? 'page' : undefined}
							class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors {isActive(
								link.href,
								link.exact
							)
								? 'bg-muted text-foreground'
								: 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'}"
						>
							<link.icon class="h-4 w-4" />
							{link.label}
						</a>
					{/each}
				</nav>
			</div>

			<div class="flex items-center gap-2">
				<ThemeToggle />
				<NotificationBell />
				<Popover
					bind:open={userMenuOpen}
					label={m.nav_user_menu()}
					size="inline"
					triggerClass="rounded-full ring-offset-2 hover:bg-transparent hover:ring-2 hover:ring-ring"
					class="bg-card"
				>
					{#snippet trigger()}
						<Avatar
							name={data.user.name}
							email={data.user.email}
							image={data.user.image}
							size={36}
						/>
					{/snippet}
					<div class="border-b border-border px-4 py-3">
						<p class="truncate text-sm font-medium text-foreground">{data.user.name}</p>
						<p class="truncate text-xs text-muted-foreground">{data.user.email}</p>
					</div>
					<a
						href={resolve('app/settings')}
						onclick={() => (userMenuOpen = false)}
						class="flex items-center gap-2 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/50"
					>
						<Settings class="h-4 w-4" />
						{m.nav_settings()}
					</a>
					<Button
						type="button"
						variant="item"
						class="justify-start text-muted-foreground"
						onclick={signOut}
					>
						<LogOut class="h-4 w-4" />
						{m.sign_out()}
					</Button>
				</Popover>

				<Button
					type="button"
					variant="ghost"
					size="icon"
					class="md:hidden"
					aria-label={m.nav_open_menu()}
					aria-expanded={menuOpen}
					onclick={() => (menuOpen = !menuOpen)}
				>
					<Menu class="h-5 w-5" />
				</Button>
			</div>
		</div>

		{#if menuOpen}
			<nav class="border-t border-border px-4 py-2 md:hidden">
				{#each links as link (link.href)}
					<a
						href={link.href}
						onclick={() => (menuOpen = false)}
						aria-current={isActive(link.href, link.exact) ? 'page' : undefined}
						class="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium {isActive(
							link.href,
							link.exact
						)
							? 'bg-muted text-foreground'
							: 'text-muted-foreground hover:bg-muted/50'}"
					>
						<link.icon class="h-4 w-4" />
						{link.label}
					</a>
				{/each}
			</nav>
		{/if}
	</header>

	{@render children()}
	<Toasts />
</div>
