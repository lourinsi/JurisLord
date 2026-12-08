<script lang="ts">
	import {
		AlertTriangle,
		Check,
		ChevronDown,
		ChevronUp,
		ClipboardCopy,
		FileText,
		FileUp,
		Loader2,
		Sparkles,
		Upload,
		Wand2,
		X,
		Zap
	} from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import * as Dialog from '$lib/components/ui/dialog';
	import { extractReviewerFile } from '$lib/extractFileText';
	import {
		DAILY_AI_LIMIT,
		buildZeroTokenPrompt,
		customDecksStore,
		importDeckFromJson,
		incrementDailyAiQuota,
		normalizeGeneratedQuestions,
		saveCustomDeck,
		type CustomMockDeck,
		type MockExamStyle,
		type MockQuestionCount,
		type MockQuestionFormat
	} from '$lib/localMockDecks';
	import { ui } from '$lib/stores/ui.svelte';
	import { cn } from '$lib/utils';

	let {
		open = $bindable(false),
		initialFile = null,
		existingDeck = null
	}: {
		open?: boolean;
		initialFile?: File | null;
		existingDeck?: CustomMockDeck | null;
	} = $props();

	let deckTitle = $state('');
	let fileName = $state('');
	let sourceText = $state('');
	let originalLength = $state(0);
	let wasTruncated = $state(false);

	let questionCount = $state<MockQuestionCount>(10);
	let format = $state<MockQuestionFormat>('mixed');
	let examStyle = $state<MockExamStyle>('balanced');

	let isDragging = $state(false);
	let isExtracting = $state(false);
	let isGenerating = $state(false);
	let errorMessage = $state('');
	let cooldownActive = $state(false);
	let cooldownMessage = $state('');
	let manualOpen = $state(false);
	let copiedPrompt = $state(false);
	let pastedJson = $state('');
	let manualError = $state('');

	let fileInputEl: HTMLInputElement | undefined = $state();
	let jsonInputEl: HTMLInputElement | undefined = $state();

	const quota = $derived.by(() => {
		void open;
		void customDecksStore.quotaCount;
		void customDecksStore.quotaDate;
		const remaining = Math.max(0, DAILY_AI_LIMIT - customDecksStore.quotaCount);
		return {
			count: customDecksStore.quotaCount,
			limit: DAILY_AI_LIMIT,
			remaining,
			limitReached: customDecksStore.quotaCount >= DAILY_AI_LIMIT
		};
	});

	const showCooldownBanner = $derived(cooldownActive || quota.limitReached);

	// Seed from `initialFile` or `existingDeck` when modal opens
	$effect(() => {
		if (!open) return;
		customDecksStore.refreshDailyQuota();
		if (existingDeck && !sourceText) {
			deckTitle = `${existingDeck.title} (Part 2)`;
			fileName = existingDeck.fileName;
			sourceText = existingDeck.sourceText;
			originalLength = existingDeck.sourceText.length;
			wasTruncated = false;
			questionCount = existingDeck.questionCount;
			format = existingDeck.format;
			examStyle = existingDeck.examStyle;
		} else if (initialFile && !sourceText && !isExtracting) {
			void handleFile(initialFile);
		}
		if (quota.limitReached) {
			manualOpen = true;
		}
	});

	function resetModalState() {
		deckTitle = '';
		fileName = '';
		sourceText = '';
		originalLength = 0;
		wasTruncated = false;
		errorMessage = '';
		cooldownActive = false;
		cooldownMessage = '';
		manualError = '';
		pastedJson = '';
		copiedPrompt = false;
		isExtracting = false;
		isGenerating = false;
	}

	async function handleFile(file: File) {
		errorMessage = '';
		manualError = '';
		if (file.name.toLowerCase().endsWith('.json')) {
			await handleJsonImportFile(file);
			return;
		}
		isExtracting = true;
		try {
			const res = await extractReviewerFile(file);
			fileName = res.fileName;
			if (!deckTitle.trim()) {
				deckTitle = res.suggestedTitle;
			}
			sourceText = res.text;
			originalLength = res.originalLength;
			wasTruncated = res.truncated;
			if (quota.limitReached || cooldownActive) {
				manualOpen = true;
			}
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to extract text from file.';
			sourceText = '';
			fileName = '';
		} finally {
			isExtracting = false;
		}
	}

	async function handleJsonImportFile(file: File) {
		errorMessage = '';
		isExtracting = true;
		try {
			const deck = await importDeckFromJson(file);
			ui.toast(`Imported "${deck.title}" (${deck.questions.length} questions)!`);
			open = false;
			resetModalState();
			await goto(`/module/${deck.id}/practice`);
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to import JSON deck.';
		} finally {
			isExtracting = false;
		}
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		const file = e.dataTransfer?.files?.[0];
		if (file) void handleFile(file);
	}

	function onFileChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) void handleFile(file);
		input.value = '';
	}

	function onJsonFileChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) void handleJsonImportFile(file);
		input.value = '';
	}

	async function generateWithAi() {
		if (!sourceText || isGenerating) return;
		if (quota.limitReached) {
			cooldownActive = true;
			manualOpen = true;
			return;
		}

		errorMessage = '';
		manualError = '';
		isGenerating = true;

		try {
			const res = await fetch('/api/generate-mock', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: deckTitle.trim() || 'Custom Law Reviewer',
					sourceText,
					questionCount,
					format,
					examStyle
				})
			});

			if (res.status === 429 || res.status === 503 || res.status === 404 || res.status === 405) {
				const data = await res.json().catch(() => null);
				cooldownActive = true;
				cooldownMessage =
					data?.message ||
					'Our free AI generator is currently on cooldown due to high traffic. Try again later, or use the free Copy-Prompt & Paste-JSON mode below!';
				manualOpen = true;
				return;
			}

			const data = await res.json().catch(() => null);
			if (!res.ok || !data?.questions) {
				if (data?.error === 'COOLDOWN') {
					cooldownActive = true;
					cooldownMessage = data.message;
					manualOpen = true;
					return;
				}
				throw new Error(data?.message || 'AI generation failed. Try the free Copy-Prompt mode below!');
			}

			const now = Date.now();
			const deckId = `custom_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
			const cleanTitle = deckTitle.trim() || 'Custom Law Reviewer';
			const questions = normalizeGeneratedQuestions(data.questions, deckId, cleanTitle);

			incrementDailyAiQuota();

			const deck: CustomMockDeck = {
				id: deckId,
				title: cleanTitle,
				fileName: fileName || 'Uploaded Reviewer',
				createdAt: now,
				updatedAt: now,
				questionCount,
				format,
				examStyle,
				questions,
				sourceText,
				progress: {
					answers: {},
					bookmarkedIds: [],
					bestScore: null
				}
			};

			await saveCustomDeck(deck);
			ui.toast(`Generated ${questions.length} questions for "${cleanTitle}"!`);
			open = false;
			resetModalState();
			await goto(`/module/${deck.id}/practice`);
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Failed to reach AI generator.';
			if (/cooldown|quota|429|fetch/i.test(msg)) {
				cooldownActive = true;
				manualOpen = true;
			} else {
				errorMessage = msg;
				manualOpen = true;
			}
		} finally {
			isGenerating = false;
		}
	}

	async function copyStudyPrompt() {
		if (!sourceText) return;
		const prompt = buildZeroTokenPrompt({
			title: deckTitle.trim() || 'Custom Law Reviewer',
			sourceText,
			questionCount,
			format,
			examStyle
		});
		try {
			await navigator.clipboard.writeText(prompt);
			copiedPrompt = true;
			ui.toast('Study prompt copied! Paste it into ChatGPT or Gemini.');
			setTimeout(() => (copiedPrompt = false), 3500);
		} catch {
			manualError = 'Clipboard permission denied. Please select and copy manually.';
		}
	}

	async function buildFromPastedJson() {
		manualError = '';
		if (!pastedJson.trim()) {
			manualError = 'Paste the JSON response from ChatGPT or Gemini first.';
			return;
		}
		try {
			const now = Date.now();
			const deckId = `custom_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
			const cleanTitle = deckTitle.trim() || 'Custom Law Reviewer';
			const questions = normalizeGeneratedQuestions(pastedJson, deckId, cleanTitle);

			const deck: CustomMockDeck = {
				id: deckId,
				title: cleanTitle,
				fileName: fileName || 'Manual Prompt Import',
				createdAt: now,
				updatedAt: now,
				questionCount,
				format,
				examStyle,
				questions,
				sourceText,
				progress: {
					answers: {},
					bookmarkedIds: [],
					bestScore: null
				}
			};

			await saveCustomDeck(deck);
			ui.toast(`Built "${cleanTitle}" with ${questions.length} questions!`);
			open = false;
			resetModalState();
			await goto(`/module/${deck.id}/practice`);
		} catch (err) {
			manualError =
				err instanceof Error
					? err.message
					: 'Invalid JSON format. Make sure you copied the full JSON output.';
		}
	}
</script>

<input
	bind:this={fileInputEl}
	type="file"
	accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
	class="hidden"
	onchange={onFileChange}
/>
<input
	bind:this={jsonInputEl}
	type="file"
	accept=".json,application/json"
	class="hidden"
	onchange={onJsonFileChange}
/>

<Dialog.Root
	bind:open
	onOpenChange={(isOpen) => {
		if (!isOpen) resetModalState();
	}}
>
	<Dialog.Content class="max-h-[92dvh] overflow-y-auto rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-0 sm:max-w-2xl dark:border-[#2B434E]">
		<!-- Top colorful Duolingo accent band -->
		<div class="h-2.5 w-full bg-gradient-to-r from-[#58CC02] via-[#1CB0F6] to-[#FFC800]"></div>

		<div class="flex flex-col gap-5 p-5 sm:p-7">
			<!-- Header + Daily Quota Badge -->
			<div class="flex flex-wrap items-start justify-between gap-3 pr-7">
				<div class="flex flex-col gap-1">
					<span class="inline-flex w-fit items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#1899D6] uppercase dark:text-[#66D1FF]">
						<Sparkles class="size-3.5" strokeWidth={2.5} /> Reviewer to Mock Exam
					</span>
					<Dialog.Title class="font-brand text-2xl leading-tight font-extrabold">
						Generate Custom Mock Exam
					</Dialog.Title>
					<Dialog.Description class="text-xs font-semibold text-muted-foreground">
						Upload a Philippine law reviewer (.pdf, .docx, .txt, .md) — parsed 100% in your browser and saved locally.
					</Dialog.Description>
				</div>

				<div
					class={cn(
						'inline-flex items-center gap-1.5 rounded-full border-2 border-b-3 px-3.5 py-1 text-xs font-extrabold tracking-wide uppercase tabular-nums',
						quota.limitReached
							? 'border-[#FF9600] bg-[#FFF4E5] text-[#C96B00] dark:border-[#FF9600]/50 dark:bg-[#FF9600]/20 dark:text-[#FFAD33]'
							: 'border-[#E5B400] bg-[#FFC800] text-slate-900'
					)}
					title="{quota.remaining} of {quota.limit} free AI generations left today"
				>
					<Zap class="size-3.5 shrink-0" strokeWidth={2.75} />
					<span>⚡ {quota.remaining}/{quota.limit} Free AI Generations Left Today</span>
				</div>
			</div>

			<!-- Cooldown Callout Banner (Shown on 429 or 3/3 limit reached) -->
			{#if showCooldownBanner}
				<div
					role="status"
					class="animate-duo-bounce-in flex items-start gap-3.5 rounded-2xl border-2 border-[#FF9600] border-b-4 bg-[#FFF4E5] p-4 text-sm dark:border-[#FF9600]/60 dark:bg-[#FF9600]/15"
				>
					<span class="grid size-10 shrink-0 place-items-center rounded-2xl border-2 border-[#E07D00] border-b-3 bg-[#FF9600] text-white">
						<AlertTriangle class="size-5" strokeWidth={2.5} />
					</span>
					<div class="flex flex-col gap-1">
						<p class="font-heading text-base font-extrabold text-[#C96B00] dark:text-[#FFAD33]">
							AI Generator is on Cooldown!
						</p>
						<p class="text-xs leading-relaxed font-bold text-slate-700 dark:text-slate-200">
							{cooldownMessage ||
								"We've hit today's free AI limit. Come back tomorrow, or generate a mock exam for free right now using your own ChatGPT/Gemini tab below!"}
						</p>
					</div>
				</div>
			{/if}

			<!-- Drag and Drop Zone -->
			{#if !sourceText}
				<div
					role="button"
					tabindex="0"
					ondragover={(e) => {
						e.preventDefault();
						isDragging = true;
					}}
					ondragleave={() => (isDragging = false)}
					ondrop={onDrop}
					onclick={() => !isExtracting && fileInputEl?.click()}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							fileInputEl?.click();
						}
					}}
					class={cn(
						'group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-[#1CB0F6] bg-[#DDF4FF]/40 px-6 py-8 text-center transition-all hover:bg-[#DDF4FF]/70 dark:border-[#1CB0F6]/60 dark:bg-[#1CB0F6]/10 dark:hover:bg-[#1CB0F6]/20',
						isDragging && 'scale-[1.01] border-[#58CC02] bg-[#D7FFB8]/60'
					)}
				>
					{#if isExtracting}
						<div class="grid size-14 place-items-center rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] text-white">
							<Loader2 class="size-7 animate-spin" strokeWidth={2.5} />
						</div>
						<p class="font-heading text-base font-extrabold text-foreground">
							Extracting reviewer text in your browser…
						</p>
						<p class="text-xs font-bold text-muted-foreground">
							Reading pages locally — no files are uploaded to cloud storage.
						</p>
					{:else}
						<div class="grid size-14 place-items-center rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] text-white shadow-sm transition-transform group-hover:scale-105">
							<FileUp class="size-7" strokeWidth={2.5} />
						</div>
						<div class="space-y-1">
							<p class="font-heading text-lg font-extrabold text-foreground">
								Drop your law reviewer here, or <span class="text-[#1899D6] underline dark:text-[#66D1FF]">browse files</span>
							</p>
							<p class="text-xs font-bold text-muted-foreground">
								Supports <strong class="text-foreground">.PDF</strong>, <strong class="text-foreground">.DOCX</strong>, <strong class="text-foreground">.TXT</strong>, and <strong class="text-foreground">.MD</strong> up to 15MB
							</p>
						</div>
						<div class="mt-1 flex flex-wrap items-center justify-center gap-2">
							<button
								type="button"
								onclick={(e) => {
									e.stopPropagation();
									jsonInputEl?.click();
								}}
								class="inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-slate-200 border-b-3 bg-white px-3 text-xs font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:border-[#1CB0F6] hover:text-[#1899D6] dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200"
							>
								<Upload class="size-3.5" strokeWidth={2.5} /> Import .json Deck
							</button>
						</div>
					{/if}
				</div>
			{:else}
				<!-- Loaded File Pill -->
				<div class="animate-duo-pop flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#46A302]/40 border-b-4 bg-[#D7FFB8]/45 px-4 py-3 dark:border-[#58CC02]/40 dark:bg-[#58CC02]/15">
					<div class="flex min-w-0 items-center gap-3">
						<span class="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-[#46A302] border-b-3 bg-[#58CC02] text-white">
							<FileText class="size-5" strokeWidth={2.5} />
						</span>
						<div class="min-w-0">
							<p class="truncate text-sm font-extrabold text-foreground">{fileName}</p>
							<p class="text-xs font-bold text-[#46A302] dark:text-[#7BE328]">
								{sourceText.length.toLocaleString()} chars extracted{wasTruncated
									? ` (capped from ${originalLength.toLocaleString()} chars on paragraph boundary)`
									: ''}
							</p>
						</div>
					</div>
					<button
						type="button"
						onclick={() => {
							sourceText = '';
							fileName = '';
							errorMessage = '';
						}}
						class="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-slate-200 border-b-3 bg-white px-2.5 text-xs font-extrabold text-slate-700 uppercase hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200"
					>
						<X class="size-3.5" /> Change File
					</button>
				</div>
			{/if}

			{#if errorMessage}
				<div
					role="alert"
					class="animate-duo-shake rounded-2xl border-2 border-[#EA2B2B] border-b-4 bg-[#FFDFE0] px-4 py-3 text-xs font-extrabold text-[#EA2B2B] dark:border-[#FF4B4B] dark:bg-[#FF4B4B]/20 dark:text-[#FF7878]"
				>
					{errorMessage}
				</div>
			{/if}

			<!-- Configuration Controls -->
			<div class="flex flex-col gap-4 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 dark:border-[#2B434E] dark:bg-[#131F24]/70">
				<label class="flex flex-col gap-1.5">
					<span class="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">Deck Title</span>
					<input
						type="text"
						bind:value={deckTitle}
						placeholder="e.g. Civil Procedure Finals Reviewer"
						class="h-10 w-full rounded-xl border-2 border-slate-200 bg-white px-3.5 text-sm font-extrabold text-foreground outline-none focus:border-[#1CB0F6] dark:border-[#2B434E] dark:bg-[#1A2C34]"
					/>
				</label>

				<div class="grid gap-4 sm:grid-cols-3">
					<!-- Question Count -->
					<div class="flex flex-col gap-1.5">
						<span class="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">Question Count</span>
						<div role="group" aria-label="Question count" class="flex flex-wrap gap-1.5">
							{#each [10, 20, 30] as cnt (cnt)}
								<button
									type="button"
									aria-pressed={questionCount === cnt}
									onclick={() => (questionCount = cnt as MockQuestionCount)}
									class={cn(
										'h-9 flex-1 rounded-xl border-2 border-b-3 px-2.5 text-xs font-extrabold tracking-wide uppercase tabular-nums transition-all active:translate-y-0.5 active:border-b-2',
										questionCount === cnt
											? 'border-[#1899D6] bg-[#1CB0F6] text-white'
											: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200'
									)}
								>
									{cnt} Qs
								</button>
							{/each}
						</div>
					</div>

					<!-- Format -->
					<div class="flex flex-col gap-1.5 sm:col-span-2">
						<span class="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">Format</span>
						<div role="group" aria-label="Question format" class="flex flex-wrap gap-1.5">
							{#each [['mixed', 'Mixed (T/F + MCQ)'], ['mcq', 'Multiple Choice Only'], ['tf', 'True or False Only']] as [val, label] (val)}
								<button
									type="button"
									aria-pressed={format === val}
									onclick={() => (format = val as MockQuestionFormat)}
									class={cn(
										'h-9 rounded-xl border-2 border-b-3 px-3 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
										format === val
											? 'border-[#1899D6] bg-[#1CB0F6] text-white'
											: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200'
									)}
								>
									{label}
								</button>
							{/each}
						</div>
					</div>
				</div>

				<!-- Exam Style -->
				<div class="flex flex-col gap-1.5">
					<span class="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">Exam Style</span>
					<div role="group" aria-label="Exam style" class="flex flex-wrap gap-1.5">
						{#each [['balanced', 'Balanced'], ['situational', 'Bar Situational'], ['codal', 'Codal & Memorization']] as [val, label] (val)}
							<button
								type="button"
								aria-pressed={examStyle === val}
								onclick={() => (examStyle = val as MockExamStyle)}
								class={cn(
									'h-9 rounded-xl border-2 border-b-3 px-3.5 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
									examStyle === val
										? 'border-[#E5B400] bg-[#FFC800] text-slate-900'
										: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200'
								)}
							>
								{label}
							</button>
						{/each}
					</div>
				</div>
			</div>

			<!-- Primary AI Action -->
			<div class="flex flex-col gap-2">
				<button
					type="button"
					disabled={!sourceText || isGenerating || isExtracting || quota.limitReached}
					onclick={generateWithAi}
					class="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-6 text-sm font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#4EB802] active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-45"
				>
					{#if isGenerating}
						<Loader2 class="size-5 animate-spin" strokeWidth={2.5} />
						Crafting {questionCount} Philippine Law Questions…
					{:else}
						<Wand2 class="size-5" strokeWidth={2.5} />
						Generate with AI ({quota.remaining} of {quota.limit} free left today)
					{/if}
				</button>

				{#if quota.limitReached}
					<p class="text-center text-xs font-extrabold text-[#C96B00] dark:text-[#FFAD33]">
						Daily AI limit reached (3/3 used). Resets tomorrow! Use the free manual mode below.
					</p>
				{/if}
			</div>

			<!-- Zero-Token Fallback ("Use Your Own ChatGPT / Gemini — Unlimited & Free") -->
			<div class="overflow-hidden rounded-2xl border-2 border-b-4 border-slate-200 bg-slate-50/60 dark:border-[#2B434E] dark:bg-[#131F24]/70">
				<button
					type="button"
					onclick={() => (manualOpen = !manualOpen)}
					aria-expanded={manualOpen}
					class="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-xs font-extrabold tracking-wide text-foreground uppercase transition-colors hover:bg-slate-100/80 dark:hover:bg-[#1A2C34]"
				>
					<span class="flex items-center gap-2">
						<span class="inline-flex rounded-full border border-[#1899D6] bg-[#1CB0F6] px-2 py-0.5 text-[0.65rem] font-extrabold text-white">
							ZERO-AI FALLBACK
						</span>
						<span>Use Your Own ChatGPT / Gemini — Unlimited &amp; Free</span>
					</span>
					{#if manualOpen}
						<ChevronUp class="size-4 shrink-0 text-muted-foreground" />
					{:else}
						<ChevronDown class="size-4 shrink-0 text-muted-foreground" />
					{/if}
				</button>

				{#if manualOpen}
					<div class="flex flex-col gap-3.5 border-t-2 border-slate-200 p-4 dark:border-[#2B434E]">
						<p class="text-xs leading-relaxed font-semibold text-muted-foreground">
							No AI tokens needed! Copy the pre-formatted law professor prompt (with your extracted reviewer text), paste it into your own ChatGPT or Gemini tab, then paste the JSON reply back here.
						</p>

						<div class="flex flex-wrap items-center gap-2.5">
							<button
								type="button"
								disabled={!sourceText}
								onclick={copyStudyPrompt}
								class={cn(
									'inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border-2 border-b-4 px-4 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-45',
									copiedPrompt
										? 'border-[#46A302] bg-[#58CC02] text-white'
										: 'border-[#1899D6] bg-[#1CB0F6] text-white hover:bg-[#18A2E4]'
								)}
							>
								{#if copiedPrompt}
									<Check class="size-4" strokeWidth={3} /> 1. Prompt Copied!
								{:else}
									<ClipboardCopy class="size-4" strokeWidth={2.5} /> 1. Copy Study Prompt
								{/if}
							</button>
							{#if !sourceText}
								<span class="text-xs font-bold text-[#C96B00] dark:text-[#FFAD33]">
									Drop a reviewer file above first to unlock the study prompt.
								</span>
							{/if}
						</div>

						<label class="flex flex-col gap-1.5">
							<span class="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
								2. Paste JSON Response
							</span>
							<textarea
								rows={5}
								bind:value={pastedJson}
								placeholder={'Paste the JSON object or array returned by ChatGPT / Gemini here (e.g. { "questions": [ ... ] })…'}
								class="w-full rounded-xl border-2 border-slate-200 bg-white p-3 font-mono text-xs font-semibold text-foreground outline-none focus:border-[#1CB0F6] dark:border-[#2B434E] dark:bg-[#1A2C34]"
							></textarea>
						</label>

						{#if manualError}
							<p class="rounded-xl border-2 border-[#EA2B2B] bg-[#FFDFE0] px-3 py-2 text-xs font-extrabold text-[#EA2B2B] dark:bg-[#FF4B4B]/20 dark:text-[#FF7878]">
								{manualError}
							</p>
						{/if}

						<button
							type="button"
							onclick={buildFromPastedJson}
							disabled={!pastedJson.trim()}
							class="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-5 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#4EB802] active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-45"
						>
							<Sparkles class="size-4" strokeWidth={2.5} /> Build Mock Exam
						</button>
					</div>
				{/if}
			</div>
		</div>
	</Dialog.Content>
</Dialog.Root>
