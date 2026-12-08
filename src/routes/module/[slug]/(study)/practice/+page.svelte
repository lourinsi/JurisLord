<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import Breadcrumbs from '$lib/components/common/Breadcrumbs.svelte';
	import EmptyState from '$lib/components/common/EmptyState.svelte';
	import McqQuizEngine from '$lib/components/McqQuizEngine.svelte';
	import UploadMockModal from '$lib/components/UploadMockModal.svelte';
	import { getModule } from '$lib/data/modules';
	import { allTopicsForSubject } from '$lib/topics';
	import { customDecksStore, exportDeckAsJson } from '$lib/localMockDecks';
	import { userStorage } from '$lib/stores/storage.svelte';
	import { Download, Sparkles, Target, Wand2 } from '@lucide/svelte';

	type Mode = 'practice' | 'exam';
	type Filter = 'all' | 'unanswered' | 'incorrect' | 'bookmarked';

	const subject = $derived(getModule(page.params.slug ?? '')!);
	const customDeck = $derived(
		subject?.id.startsWith('custom_')
			? customDecksStore.decks.find((d) => d.id === subject.id) ?? null
			: null
	);
	let uploadModalOpen = $state(false);
	const topicId = $derived(page.url.searchParams.get('topic') ?? 'all');
	const topic = $derived(allTopicsForSubject(subject).find((t) => t.id === topicId));
	const mode = $derived((page.url.searchParams.get('mode') === 'exam' ? 'exam' : 'practice') as Mode);
	const filter = $derived.by(() => {
		const f = page.url.searchParams.get('filter') ?? '';
		return (['unanswered', 'incorrect', 'bookmarked'].includes(f) ? f : 'all') as Filter;
	});
	const question = $derived(page.url.searchParams.get('question') ?? '');
	const stats = $derived(userStorage.stats(subject.legacyIds));

	function onchange(s: { mode: Mode; filter: Filter }) {
		const url = new URL(page.url.href);
		if (s.mode === 'exam') url.searchParams.set('mode', 'exam');
		else url.searchParams.delete('mode');
		if (s.filter === 'all') url.searchParams.delete('filter');
		else url.searchParams.set('filter', s.filter);
		url.searchParams.delete('question');
		goto(url, { replace: true, reset: false });
	}
</script>

<svelte:head><title>MCQ practice — {subject.title} — Juris Lord</title></svelte:head>

<div class="mx-auto flex max-w-[68rem] flex-col gap-5 px-4 pt-6 pb-20 sm:px-8 lg:pt-8">
	<header class="flex flex-col gap-3">
		<Breadcrumbs items={[{ label: subject.title, href: `/module/${subject.id}` }, { label: 'MCQs', href: `/module/${subject.id}/practice` }, ...(topic ? [{ label: topic.name }] : [])]} />
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div class="flex flex-col gap-1.5">
				<p class="label-caps">{topic?.eyebrow ?? 'All topics'}</p>
				<h1 class="font-heading text-3xl leading-tight font-extrabold">{topic?.name ?? 'MCQ practice'}</h1>
				{#if topic?.desc}<p class="max-w-2xl text-[0.9375rem] font-semibold text-muted-foreground">{topic.desc}</p>{/if}
			</div>
			<div class="flex flex-wrap items-center gap-2">
				{#if customDeck}
					<span class="inline-flex items-center gap-1 rounded-full border-2 border-[#E07D00] bg-[#FF9600] px-3 py-1 text-xs font-extrabold tracking-wide text-white uppercase">
						<Sparkles class="size-3.5" strokeWidth={2.5} /> Custom Upload
					</span>
					{#if customDeck.sourceText}
						<button
							type="button"
							onclick={() => (uploadModalOpen = true)}
							class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#46A302] border-b-3 bg-[#58CC02] px-3 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#4EB802]"
						>
							<Wand2 class="size-3.5" strokeWidth={2.5} /> + More Qs
						</button>
					{/if}
					<button
						type="button"
						onclick={() => exportDeckAsJson(customDeck)}
						class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-200 border-b-3 bg-white px-3 text-xs font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:border-[#1CB0F6] dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200"
					>
						<Download class="size-3.5" strokeWidth={2.5} /> Export .json
					</button>
				{/if}
				<p class="inline-flex items-center rounded-full border-2 border-[#1899D6]/30 bg-[#DDF4FF] px-3.5 py-1 text-xs font-extrabold text-[#1899D6] tabular-nums dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]">
					{stats.attempted} / {subject.mcqs.length} answered{stats.attempted ? ` · ${stats.accuracy}% correct` : ''}
				</p>
			</div>
		</div>
	</header>

	{#if !subject.mcqs.length}
		<EmptyState icon={Target} title="No practice questions in {subject.title} yet">
			This subject is reference material. Its guide and case digests are in Read.
		</EmptyState>
	{:else}
		{#key `${topicId}|${question}`}
			<McqQuizEngine lawModule={subject} {topicId} initialMode={mode} initialFilter={filter} initialQuestion={question} {onchange} />
		{/key}
	{/if}
</div>

{#if customDeck}
	<UploadMockModal bind:open={uploadModalOpen} existingDeck={customDeck} />
{/if}
