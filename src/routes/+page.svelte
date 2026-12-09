<script lang="ts">
	import {
		Archive,
		ArrowLeft,
		ArrowRight,
		BookOpen,
		Bookmark,
		Download,
		FileUp,
		Flame,
		FolderOpen,
		Gamepad2,
		GraduationCap,
		PenLine,
		Plus,
		Sparkles,
		Target,
		Trash2,
		Trophy,
		Wand2,
		Zap
	} from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import StudyBar from '$lib/components/common/StudyBar.svelte';
	import UploadMockModal from '$lib/components/UploadMockModal.svelte';
	import {
		ACTIVE_SEMESTER,
		DEFAULT_LEGACY_SEMESTER,
		getSemesterMeta,
		isArchivedSemester,
		parseSemesterParam,
		type SemesterId
	} from '$lib/config/semesters';
	import {
		CATEGORY_FILTERS,
		getModule,
		getSubjectsForSemester,
		loadSubject,
		matchesCategory,
		subjectForItem,
		type CategoryFilter
	} from '$lib/data/modules';
	import { readHref, subjectUnits } from '$lib/content';
	import { draftHasContent } from '$lib/alac';
	import {
		customDecksStore,
		deleteCustomDeck,
		exportDeckAsJson,
		type CustomMockDeck
	} from '$lib/localMockDecks';
	import { userStorage, type ReadingLocation } from '$lib/stores/storage.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { cn, pct } from '$lib/utils';
	import type { Subject, SubjectCategory } from '$lib/types';

	let category = $state<CategoryFilter>('All');
	let uploadModalOpen = $state(false);
	let droppedFile = $state<File | null>(null);
	let regenerateDeck = $state<CustomMockDeck | null>(null);
	let cardDragging = $state(false);
	let confirmDeleteId = $state<string | null>(null);

	/** URL-synced semester view (`/` -> `'2nd-sem'`, `/?sem=1st` -> `'1st-sem'`). */
	const viewSemester = $derived<SemesterId>(
		parseSemesterParam(page.url.searchParams.get('sem')) ?? ACTIVE_SEMESTER
	);
	const isViewingArchive = $derived(viewSemester !== ACTIVE_SEMESTER);
	const activeSemMeta = getSemesterMeta(ACTIVE_SEMESTER);
	const viewedSemMeta = $derived(getSemesterMeta(viewSemester));

	const activeSemModules = $derived(getSubjectsForSemester(ACTIVE_SEMESTER));
	const firstSemModules = $derived(getSubjectsForSemester('1st-sem'));
	const viewedBuiltInModules = $derived(getSubjectsForSemester(viewSemester));

	/** Category filter pills tailored to the currently viewed semester. */
	const visibleCategoryFilters = $derived.by((): CategoryFilter[] => {
		const present = new Set<CategoryFilter>(['All']);
		for (const m of viewedBuiltInModules) {
			const cat = (
				m.subjectCategory === 'Civil Law — Supplement' ? 'Civil Law' : m.subjectCategory
			) as CategoryFilter;
			present.add(cat);
		}
		if (!isViewingArchive) {
			present.add('Custom Mocks');
		}
		return CATEGORY_FILTERS.filter((c) => present.has(c));
	});

	// Reset category to 'All' if the active filter isn't part of the current semester's filter set.
	$effect(() => {
		if (!visibleCategoryFilters.includes(category)) {
			category = 'All';
		}
	});

	const shownBuiltIn = $derived(
		viewedBuiltInModules.filter((m) => matchesCategory(m.subjectCategory, category))
	);
	const shownCustomDecks = $derived(
		!isViewingArchive && (category === 'All' || category === 'Custom Mocks')
			? customDecksStore.decks
			: []
	);

	// Scoped stats for active 2nd Sem (+ custom mocks) and archived 1st Sem
	const firstSemLegacyIds = $derived(firstSemModules.flatMap((m) => m.legacyIds));
	const firstSemStats = $derived(userStorage.stats(firstSemLegacyIds));
	const firstSemTotals = $derived({
		mcqs: firstSemModules.reduce((n, m) => n + (m.mcqs.length || m.mcqCount || 0), 0),
		essays: firstSemModules.reduce((n, m) => n + (m.essays.length || m.essayCount || 0), 0)
	});

	const activeSemScopeIds = $derived([
		...activeSemModules.flatMap((m) => m.legacyIds),
		...customDecksStore.decks.map((d) => d.id)
	]);
	const activeSemStats = $derived(
		activeSemScopeIds.length > 0
			? userStorage.stats(activeSemScopeIds)
			: { attempted: 0, correct: 0, accuracy: 0, mastered: 0 }
	);
	const activeSemTotals = $derived({
		mcqs:
			activeSemModules.reduce((n, m) => n + (m.mcqs.length || m.mcqCount || 0), 0) +
			customDecksStore.decks.reduce((sum, d) => sum + d.questions.length, 0),
		essays: activeSemModules.reduce((n, m) => n + (m.essays.length || m.essayCount || 0), 0)
	});

	function switchSemesterView(next: SemesterId) {
		category = 'All';
		confirmDeleteId = null;
		const url = new URL(page.url.href);
		if (next === ACTIVE_SEMESTER) {
			url.searchParams.delete('sem');
		} else {
			url.searchParams.set('sem', getSemesterMeta(next).queryParam);
		}
		goto(url, { reset: false });
	}

	function openCreateModal(file: File | null = null, existing: CustomMockDeck | null = null) {
		droppedFile = file;
		regenerateDeck = existing;
		uploadModalOpen = true;
	}

	async function handleDeleteDeck(deck: CustomMockDeck) {
		await deleteCustomDeck(deck.id);
		confirmDeleteId = null;
		ui.toast(`Deleted custom deck "${deck.title}"`);
	}

	/** Active-semester built-in subjects and local custom uploads get top priority in hero resume cards. */
	function isPriorityResumeSubject(subject: Subject | undefined): boolean {
		if (!subject) return false;
		if (subject.id.startsWith('custom_')) return true;
		return (subject.semester ?? DEFAULT_LEGACY_SEMESTER) === ACTIVE_SEMESTER;
	}

	/** Continue Reading: prioritize active 2nd Sem / custom deck reading; fall back to latest 1st Sem reading. */
	const last = $derived.by((): ReadingLocation | undefined => {
		const candidates: ReadingLocation[] = [];
		if (userStorage.reading.last) candidates.push(userStorage.reading.last);
		for (const r of userStorage.reading.recent) {
			if (!candidates.some((c) => c.subjectId === r.subjectId && c.partId === r.partId)) {
				candidates.push(r);
			}
		}
		candidates.sort((a, b) => b.at - a.at);
		const priority = candidates.find((loc) => isPriorityResumeSubject(getModule(loc.subjectId)));
		return priority ?? candidates[0];
	});
	const lastSubject = $derived(last ? getModule(last.subjectId) : undefined);
	const recent = $derived(
		userStorage.reading.recent
			.filter((r) => !(last && r.subjectId === last.subjectId && r.partId === last.partId))
			.slice(0, 4)
	);
	const bookmarks = $derived(userStorage.reading.bookmarks.slice(0, 4));

	/** Continue Practice: prioritize active 2nd Sem or custom deck attempts; fall back cleanly to latest 1st Sem attempt. */
	const lastPractice = $derived.by(() => {
		let bestPriority: { id: string; at: number } | null = null;
		let bestFallback: { id: string; at: number } | null = null;
		for (const a of Object.values(userStorage.mcqAttempts)) {
			const subj = subjectForItem(a.questionId);
			if (!subj) continue;
			if (isPriorityResumeSubject(subj)) {
				if (!bestPriority || a.timestamp > bestPriority.at) {
					bestPriority = { id: a.questionId, at: a.timestamp };
				}
			} else if (!bestFallback || a.timestamp > bestFallback.at) {
				bestFallback = { id: a.questionId, at: a.timestamp };
			}
		}
		const best = bestPriority ?? bestFallback;
		if (!best) return null;
		const subject = subjectForItem(best.id);
		if (subject && !subject.mcqs.length) {
			void loadSubject(subject.id, 'practice');
			return null;
		}
		const q = subject?.mcqs.find((x) => x.id === best.id);
		if (!subject || !q) return null;
		const inTopic = subject.mcqs.filter((x) => x.topicId === q.topicId);
		const answered = inTopic.filter((x) => userStorage.mcqAttempts[x.id]).length;
		return {
			subject,
			topicId: q.topicId ?? 'all',
			topic: subject.topics?.find((t) => t.id === q.topicId)?.name ?? q.topic,
			answered,
			total: inTopic.length
		};
	});

	/** Draft in progress: prioritize active 2nd Sem drafts; fall back cleanly to latest 1st Sem draft. */
	const lastDraft = $derived.by(() => {
		const drafts = Object.values(userStorage.essayDrafts)
			.filter((x) => !x.isMastered && draftHasContent(x))
			.sort((a, b) => b.updatedAt - a.updatedAt);
		if (!drafts.length) return null;
		const d =
			drafts.find((item) => isPriorityResumeSubject(subjectForItem(item.essayId))) ?? drafts[0];
		const subject = subjectForItem(d.essayId);
		if (subject && !subject.essays.length) {
			void loadSubject(subject.id, 'essays');
			return null;
		}
		const e = subject?.essays.find((x) => x.id === d.essayId);
		return subject && e ? { subject, essay: e, at: d.updatedAt } : null;
	});

	const when = (t: number) => {
		const days = Math.floor((Date.now() - t) / 86_400_000);
		return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
	};

	function subjectReadingProgress(m: Subject) {
		if (m.sources.length > 0) {
			return userStorage.readingProgress(subjectUnits(m));
		}
		const prefix = `${m.id}:`;
		let studied = 0;
		let visited = 0;
		for (const k of Object.keys(userStorage.reading.studied)) {
			if (k.startsWith(prefix)) studied++;
		}
		for (const k of Object.keys(userStorage.reading.visited)) {
			if (k.startsWith(prefix) && !userStorage.reading.studied[k]) visited++;
		}
		return { studied, visited, total: m.unitCount ?? 0 };
	}

	const CATEGORY_THEME: Record<SubjectCategory, { band: string; pill: string; bar: string }> = {
		'Civil Law': {
			band: 'bg-[#1CB0F6]',
			pill: 'border-[#1899D6] bg-[#1CB0F6] text-white',
			bar: 'bg-[#1CB0F6]'
		},
		'Civil Law — Supplement': {
			band: 'bg-[#1CB0F6]',
			pill: 'border-[#1899D6] bg-[#1CB0F6] text-white',
			bar: 'bg-[#1CB0F6]'
		},
		'Political Law': {
			band: 'bg-[#FFC800]',
			pill: 'border-[#E5B400] bg-[#FFC800] text-slate-900',
			bar: 'bg-[#FFC800]'
		},
		'Criminal Law': {
			band: 'bg-[#FF4B4B]',
			pill: 'border-[#EA2B2B] bg-[#FF4B4B] text-white',
			bar: 'bg-[#FF4B4B]'
		},
		'Remedial Law': {
			band: 'bg-[#58CC02]',
			pill: 'border-[#46A302] bg-[#58CC02] text-white',
			bar: 'bg-[#58CC02]'
		},
		'Legal Method': {
			band: 'bg-[#CE82FF]',
			pill: 'border-[#A55EEA] bg-[#CE82FF] text-white',
			bar: 'bg-[#CE82FF]'
		},
		'Custom Mocks': {
			band: 'bg-[#FF9600]',
			pill: 'border-[#E07D00] bg-[#FF9600] text-white',
			bar: 'bg-[#FF9600]'
		}
	};
</script>

<svelte:head><title>Juris Lord — Philippine Law Study Guide</title></svelte:head>

<div class="mx-auto flex max-w-[75rem] flex-col gap-10 px-4 pt-8 pb-14 sm:px-8 sm:pt-10">
	<h1 class="sr-only">Juris Lord</h1>

	<section aria-label="Pick up where you left off" class="flex flex-wrap gap-5">
		{#if last && lastSubject}
			{@const lastTheme = CATEGORY_THEME[lastSubject.subjectCategory]}
			{@const lastArchived = isArchivedSemester(lastSubject.semester)}
			<a href={readHref(last.subjectId, last.partId, last.anchor)} class="group relative flex min-w-0 flex-[2_1_30rem] flex-col justify-between gap-4 overflow-hidden rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-6 text-foreground no-underline transition-all duration-150 hover:-translate-y-0.5 hover:border-[#58CC02]/70 sm:p-7 dark:border-[#2B434E] dark:hover:border-[#58CC02]/70">
				<div class="flex flex-col gap-3">
					<div class="flex items-center justify-between gap-3">
						<div class="flex flex-wrap items-center gap-2">
							<span class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#46A302]/30 bg-[#D7FFB8] px-3 py-1 text-xs font-extrabold tracking-wide text-[#46A302] uppercase dark:border-[#58CC02]/40 dark:bg-[#58CC02]/20 dark:text-[#7BE328]">
								<Sparkles class="size-3.5" strokeWidth={2.5} /> Continue Reading Quest
							</span>
							{#if lastArchived && lastSubject.semester}
								<span class="inline-flex items-center rounded-full border border-[#E5B400]/50 bg-[#FFF5CC] px-2.5 py-0.5 text-[0.68rem] font-extrabold tracking-wide text-[#946200] uppercase dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
									{getSemesterMeta(lastSubject.semester).shortLabel}
								</span>
							{/if}
						</div>
						<span class="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] text-white shadow-sm transition-transform group-hover:scale-105">
							<BookOpen class="size-6 drop-shadow-[0_0_6px_rgba(255,255,255,0.65)]" strokeWidth={2.5} />
						</span>
					</div>
					<p class="flex items-center gap-2 text-sm font-bold text-muted-foreground">
						<span class={cn('h-3.5 w-1.5 rounded-full', lastTheme.band)}></span>
						{lastSubject.title}
					</p>
					<h2 class="font-heading text-2xl leading-tight font-extrabold sm:text-3xl">{last.title}</h2>
				</div>
				<div class="mt-2 flex flex-wrap items-center gap-4">
					<span class="inline-flex h-12 items-center gap-2.5 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-6 text-sm font-extrabold tracking-wide text-white uppercase transition-all group-hover:bg-[#4EB802] group-active:border-b-2 group-active:translate-y-0.5">
						Continue <ArrowRight class="size-4" strokeWidth={3} />
					</span>
					<span class="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold tracking-wide text-slate-600 uppercase dark:bg-[#223842] dark:text-slate-300">Read {when(last.at)}</span>
				</div>
			</a>
		{:else}
			<div class="relative flex min-w-0 flex-[2_1_30rem] flex-col justify-between gap-4 overflow-hidden rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-6 sm:p-7 dark:border-[#2B434E]">
				<div class="flex items-start justify-between gap-4">
					<div class="flex flex-col gap-2">
						<span class="inline-flex w-fit items-center gap-1.5 rounded-full border-2 border-[#46A302]/35 bg-[#D7FFB8] px-3 py-1 text-xs font-extrabold tracking-wide text-[#46A302] uppercase dark:border-[#58CC02]/40 dark:bg-[#58CC02]/20 dark:text-[#7BE328]">
							<Flame class="size-3.5" strokeWidth={2.5} /> {activeSemMeta.label} · Active
						</span>
						<h2 class="font-brand text-3xl leading-tight font-extrabold sm:text-4xl">
							Level up with <span class="text-[#58CC02]">Juris Lord</span>
						</h2>
					</div>
					<span class="grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] text-white">
						<BookOpen class="size-7 drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]" strokeWidth={2.5} />
					</span>
				</div>
				<p class="max-w-xl text-base leading-relaxed font-semibold text-muted-foreground">
					{activeSemMeta.label} is live! Upload your reviewers for instant custom mock exams, jump into Juris Arcade, or open the 1st Semester archive folder below.
				</p>
			</div>
		{/if}
		{#if lastPractice || lastDraft}
			<div class="flex min-w-0 flex-[1_1_19rem] flex-col gap-5">
				{#if lastPractice}
					{@const practiceArchived = isArchivedSemester(lastPractice.subject.semester)}
					<a href="/module/{lastPractice.subject.id}/practice?topic={lastPractice.topicId}" class="group flex flex-col gap-3 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-5 text-foreground no-underline transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1CB0F6]/70 dark:border-[#2B434E] dark:hover:border-[#1CB0F6]/70">
						<div class="flex items-center justify-between gap-3">
							<div class="flex flex-wrap items-center gap-1.5">
								<span class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1899D6]/30 bg-[#DDF4FF] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#1899D6] uppercase dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]">
									<Zap class="size-3.5" strokeWidth={2.5} /> Continue Practice
								</span>
								{#if practiceArchived && lastPractice.subject.semester}
									<span class="rounded-full border border-[#E5B400]/50 bg-[#FFF5CC] px-2 py-0.5 text-[0.65rem] font-extrabold text-[#946200] uppercase dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
										{getSemesterMeta(lastPractice.subject.semester).shortLabel}
									</span>
								{/if}
							</div>
							<span class="grid size-10 shrink-0 place-items-center rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] text-white">
								<Target class="size-5" strokeWidth={2.5} />
							</span>
						</div>
						<span class="text-base leading-snug font-extrabold">{lastPractice.topic}</span>
						<div class="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-[#2B434E]">
							<span class="relative rounded-full bg-[#1CB0F6] transition-all duration-500 after:pointer-events-none after:absolute after:inset-x-1 after:top-[2px] after:h-[28%] after:rounded-full after:bg-white/30" style="width:{pct(lastPractice.answered, lastPractice.total)}%"></span>
						</div>
						<div class="flex items-center justify-between gap-2">
							<span class="truncate text-xs font-bold text-muted-foreground">{lastPractice.subject.title} · {lastPractice.answered}/{lastPractice.total}</span>
							<span class="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-3 text-xs font-extrabold tracking-wide text-white uppercase group-hover:bg-[#18A2E4]">
								Practice <ArrowRight class="size-3.5" strokeWidth={3} />
							</span>
						</div>
					</a>
				{/if}
				{#if lastDraft}
					{@const draftArchived = isArchivedSemester(lastDraft.subject.semester)}
					<a href="/module/{lastDraft.subject.id}/essays?essay={encodeURIComponent(lastDraft.essay.id)}" class="group flex flex-col gap-2.5 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-5 text-foreground no-underline transition-all duration-150 hover:-translate-y-0.5 hover:border-[#CE82FF] dark:border-[#2B434E]">
						<div class="flex items-center justify-between gap-2">
							<div class="flex flex-wrap items-center gap-1.5">
								<span class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#A55EEA]/30 bg-[#F3E8FF] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#8930C9] uppercase dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]">
									<PenLine class="size-3.5" strokeWidth={2.5} /> Draft in progress
								</span>
								{#if draftArchived && lastDraft.subject.semester}
									<span class="rounded-full border border-[#E5B400]/50 bg-[#FFF5CC] px-2 py-0.5 text-[0.65rem] font-extrabold text-[#946200] uppercase dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
										{getSemesterMeta(lastDraft.subject.semester).shortLabel}
									</span>
								{/if}
							</div>
							<span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[0.7rem] font-extrabold text-slate-600 dark:bg-[#223842] dark:text-slate-300">{when(lastDraft.at)}</span>
						</div>
						<span class="text-base font-extrabold">{lastDraft.essay.title}</span>
						<span class="text-xs font-bold text-muted-foreground">ALAC · {lastDraft.subject.title}</span>
					</a>
				{/if}
			</div>
		{/if}
	</section>

	{#if recent.length || bookmarks.length}
		<section aria-label="Recently viewed and bookmarks" class="flex flex-wrap gap-8">
			{#if recent.length}
				<div class="flex min-w-0 flex-[2_1_30rem] flex-col gap-3">
					<h2 class="font-heading text-xl font-extrabold">Recently viewed</h2>
					<div class="grid gap-3 sm:grid-cols-2">
						{#each recent as r (r.subjectId + r.partId)}
							{@const s = getModule(r.subjectId)}
							<a href={readHref(r.subjectId, r.partId, r.anchor)} class="flex flex-col gap-1.5 rounded-2xl border-2 border-b-4 border-slate-200 bg-card px-4 py-3.5 text-foreground no-underline transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1CB0F6]/60 dark:border-[#2B434E]">
								<span class="flex items-center gap-2 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
									<span class={cn('h-3 w-1.5 rounded-full', s ? CATEGORY_THEME[s.subjectCategory].band : 'bg-border')}></span>
									<span class="truncate">{s?.title}</span>
									{#if s?.semester && isArchivedSemester(s.semester)}
										<span class="ml-auto shrink-0 rounded-full bg-[#FFF5CC] px-1.5 py-px text-[0.62rem] font-extrabold text-[#946200] dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
											{getSemesterMeta(s.semester).shortLabel}
										</span>
									{/if}
								</span>
								<span class="text-[0.9375rem] font-extrabold">{r.title}</span>
							</a>
						{/each}
					</div>
				</div>
			{/if}
			{#if bookmarks.length}
				<div class="flex min-w-0 flex-[1_1_18rem] flex-col gap-3">
					<div class="flex items-baseline justify-between">
						<h2 class="font-heading text-xl font-extrabold">Bookmarks</h2>
						<a href="/saved?tab=bookmarks" class="text-xs font-extrabold tracking-wide text-[#1CB0F6] uppercase no-underline hover:underline">All saved</a>
					</div>
					<ul class="flex flex-col overflow-hidden rounded-2xl border-2 border-b-4 border-slate-200 bg-card dark:border-[#2B434E]">
						{#each bookmarks as b (b.id)}
							<li class="border-t-2 border-slate-100 first:border-t-0 dark:border-[#2B434E]">
								<a href={readHref(b.subjectId, b.partId, b.anchor)} class="flex items-start gap-3 px-4 py-3 text-foreground no-underline transition-colors hover:bg-slate-50 dark:hover:bg-[#223842]">
									<Bookmark class="mt-0.5 size-4 shrink-0 fill-[#FFC800] text-[#E5B400]" />
									<span class="flex flex-col gap-0.5"><span class="text-sm font-extrabold">{b.title}</span><span class="text-xs font-bold text-muted-foreground">{getModule(b.subjectId)?.title}</span></span>
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</section>
	{/if}

	<section id="subjects" aria-labelledby="subjects-h" class="flex scroll-mt-20 flex-col gap-5">
		{#if isViewingArchive}
			<!-- Exclusive Archived 1st Semester Folder Header Banner -->
			<div class="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-b-4 border-[#E5B400]/70 bg-[#FFF9E0] p-4 sm:px-6 sm:py-5 dark:border-[#FFC800]/40 dark:bg-[#FFC800]/10">
				<div class="flex flex-wrap items-center gap-3">
					<button
						type="button"
						onclick={() => switchSemesterView(ACTIVE_SEMESTER)}
						class="inline-flex h-10 cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-4 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#18A2E4] active:translate-y-0.5 active:border-b-2"
					>
						<ArrowLeft class="size-4" strokeWidth={3} /> Back to {activeSemMeta.label}
					</button>
					<span class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#E5B400] bg-[#FFC800] px-3 py-1 text-xs font-extrabold tracking-wide text-slate-900 uppercase">
						<Archive class="size-3.5" strokeWidth={2.5} /> Archived: {viewedSemMeta.label}
					</span>
				</div>
				<p class="inline-flex items-center gap-2 rounded-full border-2 border-[#E5B400]/50 bg-white/90 px-3.5 py-1 text-xs font-extrabold tracking-wide text-[#946200] tabular-nums dark:border-[#FFC800]/35 dark:bg-[#1A2C34] dark:text-[#FFD633]">
					{firstSemStats.attempted} / {firstSemTotals.mcqs} MCQs{firstSemStats.attempted ? ` · ${firstSemStats.accuracy}% correct` : ''} · {firstSemStats.mastered} / {firstSemTotals.essays} essays mastered
				</p>
			</div>

			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 id="subjects-h" class="font-heading text-2xl font-extrabold">
					{viewedSemMeta.label} Subjects
					<span class="ml-1.5 inline-flex align-middle rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-600 tabular-nums dark:bg-[#223842] dark:text-slate-300">
						{firstSemModules.length}
					</span>
				</h2>
			</div>
		{:else}
			<!-- Active 2nd Semester Subjects Header -->
			<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
				<div class="flex flex-wrap items-center gap-3">
					<h2 id="subjects-h" class="font-heading text-2xl font-extrabold">Subjects</h2>
					<span class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#46A302]/35 bg-[#D7FFB8] px-3 py-1 text-xs font-extrabold tracking-wide text-[#46A302] uppercase dark:border-[#58CC02]/45 dark:bg-[#58CC02]/20 dark:text-[#7BE328]">
						<Sparkles class="size-3.5" strokeWidth={2.5} /> {activeSemMeta.label}
					</span>
					{#if activeSemTotals.mcqs > 0 || activeSemTotals.essays > 0}
						<p class="inline-flex items-center gap-2 rounded-full border-2 border-[#E5B400]/50 bg-[#FFF5CC] px-3.5 py-1 text-xs font-extrabold tracking-wide text-[#946200] tabular-nums dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
							{activeSemStats.attempted} / {activeSemTotals.mcqs} MCQs{activeSemStats.attempted ? ` · ${activeSemStats.accuracy}% correct` : ''}{#if activeSemTotals.essays > 0} · {activeSemStats.mastered} / {activeSemTotals.essays} essays mastered{/if}
						</p>
					{/if}
				</div>
				<button
					type="button"
					onclick={() => openCreateModal()}
					class="inline-flex h-10 cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-4 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#4EB802] active:translate-y-0.5 active:border-b-2"
				>
					<Plus class="size-4" strokeWidth={3} /> Create Custom Mock Exam
				</button>
			</div>
		{/if}

		<!-- Category Filters -->
		<div role="group" aria-label="Filter subjects by category" class="flex flex-wrap gap-2">
			{#each visibleCategoryFilters as c (c)}
				<button
					type="button"
					aria-pressed={category === c}
					onclick={() => (category = c)}
					class={cn(
						'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-4 px-3.5 text-xs font-extrabold tracking-wide uppercase transition-all duration-150 active:border-b-2 active:translate-y-0.5',
						category === c
							? c === 'Custom Mocks'
								? 'border-[#E07D00] bg-[#FF9600] text-white'
								: 'border-[#1899D6] bg-[#1CB0F6] text-white'
							: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300 dark:hover:bg-[#223842]'
					)}
				>
					{c}
					{#if c === 'Custom Mocks' && customDecksStore.decks.length > 0}
						<span class={cn('rounded-full px-1.5 py-px text-[0.68rem] font-extrabold tabular-nums', category === c ? 'bg-white/25 text-white' : 'bg-[#FFF4E5] text-[#C96B00] dark:bg-[#FF9600]/20 dark:text-[#FFAD33]')}>
							{customDecksStore.decks.length}
						</span>
					{/if}
				</button>
			{/each}
		</div>

		<!-- Subjects Grid -->
		<div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			<!-- Active 2nd Sem Empty State Card (Strict 2nd Sem default; never falls back to 1st Sem here) -->
			{#if !isViewingArchive && activeSemModules.length === 0 && category !== 'Custom Mocks'}
				<div class="relative flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border-2 border-b-4 border-[#58CC02]/45 bg-card p-6 sm:col-span-2 sm:p-7 dark:border-[#58CC02]/35">
					<div class="absolute inset-x-0 top-0 h-2.5 bg-gradient-to-r from-[#58CC02] via-[#1CB0F6] to-[#FFC800]"></div>
					<div class="flex flex-col gap-3 pt-1">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<span class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#46A302]/30 bg-[#D7FFB8] px-3 py-1 text-xs font-extrabold tracking-wide text-[#46A302] uppercase dark:border-[#58CC02]/40 dark:bg-[#58CC02]/20 dark:text-[#7BE328]">
								<Sparkles class="size-3.5" strokeWidth={2.5} /> {activeSemMeta.label} Is Live
							</span>
							<span class="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] text-white shadow-sm">
								<GraduationCap class="size-6" strokeWidth={2.5} />
							</span>
						</div>
						<div class="space-y-1.5">
							<h3 class="font-brand text-2xl leading-tight font-extrabold text-foreground sm:text-[1.75rem]">
								{activeSemMeta.label} is live!
							</h3>
							<p class="max-w-xl text-sm leading-relaxed font-semibold text-muted-foreground sm:text-[0.9375rem]">
								Built-in {activeSemMeta.shortLabel} subjects are coming soon. Already studying for {activeSemMeta.shortLabel}? Upload your own reviewers or syllabus notes to create a custom mock exam right now.
							</p>
						</div>
					</div>
					<div class="flex flex-wrap items-center gap-3">
						<button
							type="button"
							onclick={() => openCreateModal()}
							class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-5 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#4EB802] active:translate-y-0.5 active:border-b-2"
						>
							<Plus class="size-4" strokeWidth={3} /> Create Custom Mock Exam
						</button>
						<a
							href="/arcade"
							class="inline-flex h-11 items-center gap-2 rounded-2xl border-2 border-slate-200 border-b-4 bg-white px-4 text-xs font-extrabold tracking-wide text-slate-700 uppercase no-underline transition-all hover:border-[#CE82FF] hover:bg-[#F3E8FF]/60 hover:text-[#8930C9] active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200 dark:hover:border-[#CE82FF]/60 dark:hover:text-[#DDA6FF]"
						>
							<Gamepad2 class="size-4 text-[#CE82FF]" strokeWidth={2.5} /> Open Juris Arcade
						</a>
					</div>
				</div>
			{/if}

			<!-- Custom Uploaded Mock Decks (accessible in active 2nd Sem view & Custom Mocks filter) -->
			{#each shownCustomDecks as deck (deck.id)}
				{@const s = userStorage.stats([deck.id])}
				<article class="animate-duo-bounce-in flex flex-col overflow-hidden rounded-3xl border-2 border-b-4 border-slate-200 bg-card transition-transform duration-150 hover:-translate-y-0.5 dark:border-[#2B434E]">
					<div class="h-2.5 w-full bg-[#FF9600]"></div>
					<div class="flex flex-1 flex-col gap-4 p-5">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<span class="inline-flex items-center gap-1 rounded-full border-2 border-b-3 border-[#E07D00] bg-[#FF9600] px-3 py-0.5 text-[0.6875rem] font-extrabold tracking-wide text-white uppercase">
								<Sparkles class="size-3" strokeWidth={2.5} /> Custom Upload
							</span>
							{#if deck.progress.bestScore !== null}
								<span class="inline-flex items-center gap-1 rounded-full border border-[#E5B400] bg-[#FFF5CC] px-2.5 py-0.5 text-[0.6875rem] font-extrabold text-[#946200] tabular-nums dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
									<Trophy class="size-3" /> Best {deck.progress.bestScore}%
								</span>
							{/if}
						</div>
						<div class="flex flex-col gap-1.5">
							<h3 class="font-heading text-xl leading-snug font-extrabold">
								<a href="/module/{deck.id}/practice" class="text-foreground no-underline hover:text-[#1CB0F6]">{deck.title}</a>
							</h3>
							<p class="text-[0.8125rem] leading-relaxed font-semibold text-muted-foreground">
								{deck.fileName} · {deck.questions.length} questions · {deck.examStyle === 'situational' ? 'Bar Situational' : deck.examStyle === 'codal' ? 'Codal & Memorization' : 'Balanced'}
							</p>
						</div>
						<dl class="mt-auto grid grid-cols-[4.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-[0.8125rem]">
							<dt class="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
								<Target class="size-3.5 text-[#1CB0F6]" strokeWidth={2.5} />MCQs
							</dt>
							<dd class="m-0">
								<div class="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-[#2B434E]">
									<span class="relative rounded-full bg-[#1CB0F6] transition-all duration-500 after:pointer-events-none after:absolute after:inset-x-1 after:top-[2px] after:h-[28%] after:rounded-full after:bg-white/30" style="width:{pct(s.attempted, deck.questions.length)}%"></span>
								</div>
							</dd>
							<dd class="m-0 rounded-full bg-[#DDF4FF] px-2 py-0.5 text-[0.7rem] font-extrabold text-[#1899D6] tabular-nums dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]">
								{s.attempted}/{deck.questions.length}
							</dd>
						</dl>
					</div>
					<div class="flex flex-wrap items-center gap-2 border-t-2 border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-[#2B434E] dark:bg-[#15242B]">
						<a href="/module/{deck.id}/practice" class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-3 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:bg-[#18A2E4] active:border-b-2 active:translate-y-0.5">
							Practice <ArrowRight class="size-3.5" strokeWidth={3} />
						</a>
						<a href="/module/{deck.id}/practice?mode=exam" class="inline-flex h-9 items-center justify-center rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-3 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:bg-[#4EB802] active:border-b-2 active:translate-y-0.5">
							Timed Exam
						</a>
						{#if deck.sourceText}
							<button
								type="button"
								onclick={() => openCreateModal(null, deck)}
								title="Generate more questions from this reviewer"
								aria-label="Generate more questions from {deck.title}"
								class="grid size-9 cursor-pointer place-items-center rounded-xl border-2 border-slate-200 border-b-4 bg-white text-slate-700 transition-all hover:border-[#FFC800] hover:bg-[#FFF5CC] active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200"
							>
								<Wand2 class="size-4" strokeWidth={2.5} />
							</button>
						{/if}
						<button
							type="button"
							onclick={() => exportDeckAsJson(deck)}
							title="Export deck as .json"
							aria-label="Export {deck.title} as JSON"
							class="grid size-9 cursor-pointer place-items-center rounded-xl border-2 border-slate-200 border-b-4 bg-white text-slate-700 transition-all hover:border-[#1CB0F6] hover:text-[#1899D6] active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200"
						>
							<Download class="size-4" strokeWidth={2.5} />
						</button>
						{#if confirmDeleteId === deck.id}
							<button
								type="button"
								onclick={() => handleDeleteDeck(deck)}
								class="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border-2 border-[#EA2B2B] border-b-4 bg-[#FF4B4B] px-2.5 text-[0.7rem] font-extrabold tracking-wide text-white uppercase"
							>
								Confirm
							</button>
						{:else}
							<button
								type="button"
								onclick={() => (confirmDeleteId = deck.id)}
								title="Delete custom deck"
								aria-label="Delete {deck.title}"
								class="grid size-9 cursor-pointer place-items-center rounded-xl border-2 border-slate-200 border-b-4 bg-white text-slate-500 transition-all hover:border-[#EA2B2B] hover:bg-[#FFDFE0] hover:text-[#EA2B2B] active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300"
							>
								<Trash2 class="size-4" strokeWidth={2.5} />
							</button>
						{/if}
					</div>
				</article>
			{/each}

			<!-- Dashed Dropzone Card for Uploading Reviewer (Active 2nd Sem view & Custom Mocks filter) -->
			{#if !isViewingArchive && (category === 'All' || category === 'Custom Mocks')}
				<div
					role="button"
					tabindex="0"
					ondragover={(e) => {
						e.preventDefault();
						cardDragging = true;
					}}
					ondragleave={() => (cardDragging = false)}
					ondrop={(e) => {
						e.preventDefault();
						cardDragging = false;
						const f = e.dataTransfer?.files?.[0];
						if (f) openCreateModal(f);
					}}
					onclick={() => openCreateModal()}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							openCreateModal();
						}
					}}
					class={cn(
						'group flex min-h-[15.5rem] cursor-pointer flex-col items-center justify-center gap-3.5 rounded-3xl border-2 border-dashed border-[#1CB0F6] bg-[#DDF4FF]/35 p-6 text-center transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#DDF4FF]/65 dark:border-[#1CB0F6]/50 dark:bg-[#1CB0F6]/10 dark:hover:bg-[#1CB0F6]/20',
						cardDragging && 'scale-[1.01] border-[#58CC02] bg-[#D7FFB8]/60'
					)}
				>
					<span class="grid size-14 place-items-center rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] text-white shadow-sm transition-transform group-hover:scale-105">
						<FileUp class="size-7" strokeWidth={2.5} />
					</span>
					<div class="space-y-1">
						<h3 class="font-heading text-lg font-extrabold text-foreground">
							Upload Reviewer → Generate Mock Exam
						</h3>
						<p class="max-w-xs text-xs leading-relaxed font-semibold text-muted-foreground">
							Drop a <strong class="text-foreground">.PDF</strong>, <strong class="text-foreground">.DOCX</strong>, <strong class="text-foreground">.TXT</strong>, <strong class="text-foreground">.MD</strong>, or <strong class="text-foreground">.JSON</strong> deck to build custom Philippine law MCQs locally.
						</p>
					</div>
					<span class="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-4 text-xs font-extrabold tracking-wide text-white uppercase transition-all group-hover:bg-[#4EB802]">
						<Plus class="size-4" strokeWidth={3} /> Create Mock Exam
					</span>
				</div>
			{/if}

			<!-- Built-in Subject Cards for the Currently Viewed Semester -->
			{#each shownBuiltIn as m (m.id)}
				{@const themeColor = CATEGORY_THEME[m.subjectCategory]}
				{@const s = userStorage.stats(m.legacyIds)}
				{@const r = subjectReadingProgress(m)}
				{@const mMcqs = m.mcqs.length || m.mcqCount || 0}
				{@const mEssays = m.essays.length || m.essayCount || 0}
				{@const cont = userStorage.reading.lastBySubject[m.id]}
				<article class="group relative flex flex-col overflow-hidden rounded-3xl border-2 border-b-4 border-slate-200 bg-card transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1CB0F6]/70 dark:border-[#2B434E] dark:hover:border-[#1CB0F6]/70">
					<!-- Colorful top header band -->
					<div class={cn('h-2.5 w-full', themeColor.band)}></div>
					<div class="flex flex-1 flex-col gap-4 p-5">
						<div class="flex items-center justify-between gap-2">
							<span class={cn('inline-flex items-center rounded-full border-2 border-b-3 px-3 py-0.5 text-[0.6875rem] font-extrabold tracking-wide uppercase', themeColor.pill)}>
								{m.subjectCategory.replace(' — Supplement', '')}
							</span>
							{#if isViewingArchive && m.semester}
								<span class="rounded-full border border-[#E5B400]/50 bg-[#FFF5CC] px-2 py-0.5 text-[0.65rem] font-extrabold tracking-wide text-[#946200] uppercase dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]">
									{getSemesterMeta(m.semester).shortLabel}
								</span>
							{/if}
						</div>
						<div class="flex flex-col gap-1.5">
							<h3 class="font-heading text-xl leading-snug font-extrabold">
								<a href="/module/{m.id}" class="text-foreground no-underline after:absolute after:inset-0 after:z-0 group-hover:text-[#1CB0F6]">{m.title}</a>
							</h3>
							<p class="text-[0.8125rem] leading-relaxed font-semibold text-muted-foreground">{m.legalScope.length > 110 ? m.legalScope.slice(0, 108) + '…' : m.legalScope}</p>
						</div>
						<dl class="mt-auto grid grid-cols-[4.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-[0.8125rem]">
							<dt class="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300"><BookOpen class="size-3.5 text-[#58CC02]" strokeWidth={2.5} />Read</dt>
							<dd class="m-0"><StudyBar studied={r.studied} visited={r.visited} total={r.total} label="{m.title} reading" /></dd>
							<dd class="m-0 rounded-full bg-slate-100 px-2 py-0.5 text-[0.7rem] font-extrabold text-slate-700 tabular-nums dark:bg-[#223842] dark:text-slate-200">{r.studied}/{r.total}</dd>
							{#if mMcqs}
								<dt class="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300"><Target class="size-3.5 text-[#1CB0F6]" strokeWidth={2.5} />MCQs</dt>
								<dd class="m-0">
									<div class="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-[#2B434E]">
										<span class="relative rounded-full bg-[#1CB0F6] transition-all duration-500 after:pointer-events-none after:absolute after:inset-x-1 after:top-[2px] after:h-[28%] after:rounded-full after:bg-white/30" style="width:{pct(s.attempted, mMcqs)}%"></span>
									</div>
								</dd>
								<dd class="m-0 rounded-full bg-[#DDF4FF] px-2 py-0.5 text-[0.7rem] font-extrabold text-[#1899D6] tabular-nums dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]">{s.attempted}/{mMcqs}</dd>
							{/if}
							{#if mEssays}
								<dt class="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300"><PenLine class="size-3.5 text-[#CE82FF]" strokeWidth={2.5} />Essays</dt>
								<dd class="m-0">
									<div class="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-[#2B434E]">
										<span class="relative rounded-full bg-[#CE82FF] transition-all duration-500 after:pointer-events-none after:absolute after:inset-x-1 after:top-[2px] after:h-[28%] after:rounded-full after:bg-white/30" style="width:{pct(s.mastered, mEssays)}%"></span>
									</div>
								</dd>
								<dd class="m-0 rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[0.7rem] font-extrabold text-[#8930C9] tabular-nums dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]">{s.mastered}/{mEssays}</dd>
							{/if}
						</dl>
					</div>
					<div class="relative z-10 flex flex-wrap gap-2 border-t-2 border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-[#2B434E] dark:bg-[#15242B]">
						{#if cont}
							<a href={readHref(m.id, cont.partId, cont.anchor)} class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-3 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:bg-[#4EB802] active:border-b-2 active:translate-y-0.5">Continue <ArrowRight class="size-3.5" strokeWidth={3} /></a>
						{:else}
							<a href="/module/{m.id}/read" class="inline-flex h-9 flex-1 items-center justify-center rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-3 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:bg-[#4EB802] active:border-b-2 active:translate-y-0.5">Start reading</a>
						{/if}
						<a href="/module/{m.id}" class="inline-flex h-9 items-center justify-center rounded-xl border-2 border-slate-200 border-b-4 bg-white px-3 text-xs font-extrabold tracking-wide text-slate-700 uppercase no-underline transition-all hover:bg-slate-50 active:border-b-2 active:translate-y-0.5 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200 dark:hover:bg-[#223842]">Overview</a>
						{#if mMcqs}<a href="/module/{m.id}/practice" class="inline-flex h-9 items-center justify-center rounded-xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-3 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:bg-[#18A2E4] active:border-b-2 active:translate-y-0.5">Practice</a>{/if}
					</div>
				</article>
			{/each}
		</div>

		<!-- Tactile 3D Archive Folder Card: "Show 1st Sem?" (Hidden when already inside 1st Sem folder) -->
		{#if !isViewingArchive && firstSemModules.length > 0}
			<div class="pt-3">
				<div class="relative pt-3">
					<!-- Chunky Folder Tab Lip -->
					<div
						aria-hidden="true"
						class="ml-5 h-3.5 w-36 rounded-t-2xl border-2 border-b-0 border-[#E5B400]/70 bg-[#FFE47A] dark:border-[#FFC800]/45 dark:bg-[#FFC800]/25"
					></div>
					<button
						type="button"
						onclick={() => switchSemesterView('1st-sem')}
						class="group flex w-full cursor-pointer flex-wrap items-center justify-between gap-4 rounded-3xl rounded-tl-none border-2 border-b-4 border-[#E5B400]/75 bg-gradient-to-br from-[#FFFDF2] via-[#FFF6CE]/70 to-card p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#E5B400] hover:shadow-md active:translate-y-0.5 active:border-b-2 sm:px-6 sm:py-5 dark:border-[#FFC800]/45 dark:from-[#262314] dark:via-[#1E241C] dark:to-card dark:hover:border-[#FFC800]/75"
					>
						<div class="flex min-w-0 items-center gap-4">
							<span class="grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-[#E5B400] border-b-4 bg-[#FFC800] text-slate-900 shadow-sm transition-transform group-hover:scale-105 group-hover:-rotate-3">
								<FolderOpen class="size-7" strokeWidth={2.5} />
							</span>
							<div class="flex min-w-0 flex-col gap-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-[0.7rem] font-extrabold tracking-wider text-[#946200] uppercase dark:text-[#FFD633]">
										Previous Semester
									</span>
									<span class="inline-flex items-center rounded-full border border-[#E5B400]/60 bg-[#FFF5CC] px-2.5 py-0.5 text-[0.68rem] font-extrabold text-[#946200] tabular-nums dark:border-[#FFC800]/40 dark:bg-[#FFC800]/20 dark:text-[#FFD633]">
										{firstSemModules.length} {firstSemModules.length === 1 ? 'subject' : 'subjects'}
									</span>
									{#if firstSemStats.attempted > 0 || firstSemStats.mastered > 0}
										<span class="inline-flex items-center rounded-full bg-white/80 px-2.5 py-0.5 text-[0.68rem] font-extrabold text-slate-600 tabular-nums dark:bg-[#1A2C34] dark:text-slate-300">
											{firstSemStats.attempted}/{firstSemTotals.mcqs} MCQs saved
										</span>
									{/if}
								</div>
								<span class="font-heading text-xl leading-snug font-extrabold text-foreground sm:text-2xl">
									Show 1st Sem?
								</span>
								<span class="text-xs font-semibold text-muted-foreground sm:text-[0.8125rem]">
									Open the 1st Semester archive folder — all guides, mock exams &amp; progress stay intact.
								</span>
							</div>
						</div>
						<span class="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border-2 border-[#E5B400] border-b-4 bg-[#FFC800] px-4 text-xs font-extrabold tracking-wide text-slate-900 uppercase transition-all group-hover:bg-[#F2BE00]">
							Open Folder <ArrowRight class="size-4" strokeWidth={3} />
						</span>
					</button>
				</div>
			</div>
		{/if}
	</section>
</div>

<UploadMockModal
	bind:open={uploadModalOpen}
	initialFile={droppedFile}
	existingDeck={regenerateDeck}
/>
