<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import AdminDbsTab from '#lib/components/admin/AdminDbsTab.svelte';
	import AdminKeywordsTab from '#lib/components/admin/AdminKeywordsTab.svelte';
	import AdminUsersTab from '#lib/components/admin/AdminUsersTab.svelte';
	import Tabs from '#lib/components/admin/Tabs.svelte';
	import Menu from '#lib/components/Menu.svelte';
	import { pageTitle } from '#lib/nav.ts';

	const tabs = [
		{ key: 'users', label: 'Users' },
		{ key: 'dbs', label: 'Databases' },
		{ key: 'keywords', label: 'Keywords' }
	] as const;

	type TabKey = (typeof tabs)[number]['key'];

	// The tab lives in the URL (?tab=), so refresh, bookmarks and Back keep it. Unknown → first tab.
	let activeTab: TabKey = $derived(tabs.find((t) => t.key === page.url.searchParams.get('tab'))?.key ?? 'users');

	const selectTab = (key: TabKey) => {
		const url = new URL(page.url.href);
		url.searchParams.set('tab', key);
		goto(url, { replace: true, reset: false });
	};
</script>

<svelte:head>
	<title>{pageTitle('Admin')}</title>
</svelte:head>

<div class="admin-page">
	<h1 class="title">Admin</h1>

	<Tabs {tabs} active={activeTab} onselect={selectTab} />

	<div class="tab-panel" id="tab-panel" role="tabpanel" aria-labelledby="tab-{activeTab}">
		{#if activeTab === 'users'}
			<AdminUsersTab />
		{:else if activeTab === 'dbs'}
			<AdminDbsTab />
		{:else}
			<AdminKeywordsTab />
		{/if}
	</div>

	<div class="menu-wrap">
		<Menu />
	</div>
</div>

<style>
	/* The layout's .page clips to the viewport: title, tabs and menu stay put while the panel scrolls. */
	.admin-page {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}

	.title {
		font-size: 2rem;
		font-weight: bold;
		text-align: center;
		margin: 1rem auto;
		flex: none;
	}

	.tab-panel {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		width: 100%;
		padding: 0 0.5rem;
	}

	.menu-wrap {
		flex: none;
	}
</style>
