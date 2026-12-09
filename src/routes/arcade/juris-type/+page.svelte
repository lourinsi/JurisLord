<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import {
		AlertCircle,
		ArrowRight,
		BookOpen,
		CheckCircle2,
		Eye,
		FileText,
		Flame,
		Keyboard,
		PenTool,
		Plus,
		RotateCcw,
		Save,
		Shuffle,
		Sparkles,
		Target,
		Trash2,
		Trophy,
		Volume2,
		VolumeX,
		Zap
	} from '@lucide/svelte';
	import Breadcrumbs from '$lib/components/common/Breadcrumbs.svelte';
	import ArcadeInGameNav from '$lib/components/arcade/ArcadeInGameNav.svelte';
	import PixelSprite from '$lib/components/arcade/PixelSprite.svelte';
	import {
		getArcadeMuted,
		playCountdownTick,
		playKeyClick,
		playKeyError,
		playTypingComplete,
		setArcadeMuted,
		silenceArcadeAudio
	} from '$lib/arcadeAudio';
	import { KEYBOARD_CODAL_SPRITE } from '$lib/arcadeSprites';
	import {
		JURIS_TYPE_CUSTOM_SNIPPETS_KEY,
		loadJurisTypeStats,
		recordJurisTypeResult,
		type JurisTypeStats
	} from '$lib/config/arcadeGames';
	import {
		CODAL_CATEGORIES,
		CODAL_PROVISIONS,
		LEGAL_SPELLING_WORDS,
		extractAutoClozeWords,
		normalizeToTypeableAscii,
		type CodalCategory,
		type CodalProvision
	} from '$lib/data/codalProvisions';
	import { cn } from '$lib/utils';

	type TypingMode = 'codal' | 'blitz' | 'custom';
	type GhostLevel = 1 | 2 | 3;
	type BlitzDuration = 30 | 60;
	type RunPhase = 'idle' | 'running' | 'finished';

	interface CustomSnippet {
		id: string;
		citation: string;
		title: string;
		text: string;
		createdAt: number;
	}

	interface CharMeta {
		index: number;
		expected: string;
		maskedInL2: boolean;
		maskedInL3: boolean;
	}

	interface WordSegment {
		wordIndex: number;
		cleanWord: string;
		trickyLabel: string;
		chars: CharMeta[];
		spaceChar: CharMeta | null;
	}

	interface RunSummary {
		wpm: number;
		accuracyPct: number;
		elapsedSec: number;
		correctChars: number;
		totalKeystrokes: number;
		correctKeystrokes: number;
		wordsTyped: number;
		ghostLevel: GhostLevel;
		peeksUsed: number;
		trickyWords: string[];
		isNewBestWpm: boolean;
		modeLabel: string;
		citationLabel: string;
		titleLabel: string;
		completedText: string;
	}

	const SAMPLE_CUSTOM_CITATION = 'Civil Code, Art. 1458';
	const SAMPLE_CUSTOM_TITLE = 'Definition of Contract of Sale';
	const SAMPLE_CUSTOM_TEXT =
		'By the contract of sale one of the contracting parties obligates himself to transfer the ownership and to deliver a determinate thing, and the other to pay therefor a price certain in money or its equivalent. A contract of sale may be absolute or conditional.';

	function loadSavedCustomSnippets(): CustomSnippet[] {
		if (typeof localStorage === 'undefined') return [];
		try {
			const raw = localStorage.getItem(JURIS_TYPE_CUSTOM_SNIPPETS_KEY);
			if (!raw) return [];
			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) return [];
			const valid: CustomSnippet[] = [];
			for (const item of parsed) {
				if (
					item &&
					typeof item.id === 'string' &&
					typeof item.text === 'string' &&
					item.text.trim().length > 0
				) {
					valid.push({
						id: item.id,
						citation: typeof item.citation === 'string' ? item.citation : 'Custom Snippet',
						title: typeof item.title === 'string' ? item.title : 'Saved Provision',
						text: normalizeToTypeableAscii(item.text, 2000),
						createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now()
					});
				}
			}
			return valid;
		} catch {
			return [];
		}
	}

	function persistCustomSnippets(snippets: CustomSnippet[]): void {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(JURIS_TYPE_CUSTOM_SNIPPETS_KEY, JSON.stringify(snippets));
		} catch {
			// Ignore quota errors
		}
	}

	function shuffleTerms(items: readonly string[]): string[] {
		const arr = [...items];
		for (let i = arr.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			const tmp = arr[i];
			arr[i] = arr[j];
			arr[j] = tmp;
		}
		return arr;
	}

	function normalizeLiveInputChars(raw: string): string {
		return raw
			.replace(/[\u2018\u2019\u201A\u201B\u2032`]/g, "'")
			.replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033]/g, '"')
			.replace(/[\u2013\u2014\u2015\u2212\u2011]/g, '-')
			.replace(/[\r\n]+/g, ' ');
	}

	// ---- Persistent Stats & Audio ----
	let typeStats = $state<JurisTypeStats>(loadJurisTypeStats());
	let muted = $state<boolean>(getArcadeMuted());

	// ---- Mode & Configuration State ----
	let mode = $state<TypingMode>('codal');
	let ghostLevel = $state<GhostLevel>(1); // Strict default: Level 1 (Copy)
	let blitzDuration = $state<BlitzDuration>(30);

	// Codal Sprint Filter & Active Provision
	let selectedCategory = $state<'all' | CodalCategory>('all');
	let selectedProvisionId = $state<string>(CODAL_PROVISIONS[8]?.id ?? CODAL_PROVISIONS[0].id); // Civil Code Art. 1156 crisp starter or Art. II Sec. 1

	// Custom Sandbox State
	let savedSnippets = $state<CustomSnippet[]>(loadSavedCustomSnippets());
	let customCitationInput = $state<string>(SAMPLE_CUSTOM_CITATION);
	let customTitleInput = $state<string>(SAMPLE_CUSTOM_TITLE);
	let customRawTextInput = $state<string>(SAMPLE_CUSTOM_TEXT);
	let activeCustomCitation = $state<string>(SAMPLE_CUSTOM_CITATION);
	let activeCustomTitle = $state<string>(SAMPLE_CUSTOM_TITLE);
	let activeCustomText = $state<string>(normalizeToTypeableAscii(SAMPLE_CUSTOM_TEXT, 2000));
	let showCustomEditor = $state<boolean>(true);
	let snippetSaveNotice = $state<string | null>(null);

	// Tricky Words Mini-Drill State
	let isTrickyDrillActive = $state<boolean>(false);
	let trickyDrillSourceTerms = $state<string[]>([]);
	let trickyDrillText = $state<string>('');

	// Blitz Stream State
	let blitzTermsList = $state<string[]>([]);
	let blitzText = $state<string>('');

	// ---- Live Typing Run State ----
	let runPhase = $state<RunPhase>('idle');
	let typedText = $state<string>('');
	let startedAtMs = $state<number>(0);
	let elapsedMs = $state<number>(0);
	let totalKeystrokes = $state<number>(0);
	let correctKeystrokes = $state<number>(0);
	let peeksUsed = $state<number>(0);
	let isAltPeeking = $state<boolean>(false);
	let isButtonPeeking = $state<boolean>(false);
	let mistakeLabels = $state<string[]>([]);
	let lastRunSummary = $state<RunSummary | null>(null);
	let tabArmed = $state<boolean>(false);
	let isInputFocused = $state<boolean>(false);

	// ---- DOM Refs & Caret Coordinates ----
	let hiddenInputEl = $state<HTMLInputElement | undefined>(undefined);
	let typingViewportEl = $state<HTMLDivElement | undefined>(undefined);
	let wordsContainerEl = $state<HTMLDivElement | undefined>(undefined);
	let caretX = $state<number>(0);
	let caretY = $state<number>(4);
	let caretH = $state<number>(28);

	let timerId: ReturnType<typeof setInterval> | null = null;
	let tabArmTimeoutId: ReturnType<typeof setTimeout> | null = null;
	let saveNoticeTimeoutId: ReturnType<typeof setTimeout> | null = null;
	let resizeObserver: ResizeObserver | null = null;
	let lastCountdownSecondBeeped: number | null = null;

	// ---- Derived Content ----
	const filteredProvisions = $derived<readonly CodalProvision[]>(
		selectedCategory === 'all'
			? CODAL_PROVISIONS
			: CODAL_PROVISIONS.filter((p) => p.category === selectedCategory)
	);

	const activeProvision = $derived<CodalProvision>(
		filteredProvisions.find((p) => p.id === selectedProvisionId) ??
			filteredProvisions[0] ??
			CODAL_PROVISIONS[0]
	);

	const normalizedCustomDraft = $derived<string>(
		normalizeToTypeableAscii(customRawTextInput, 2000)
	);

	const isGhostSupported = $derived<boolean>(
		!isTrickyDrillActive && (mode === 'codal' || mode === 'custom')
	);

	const effectiveGhostLevel = $derived<GhostLevel>(isGhostSupported ? ghostLevel : 1);
	const isPeeking = $derived<boolean>(
		effectiveGhostLevel > 1 && (isAltPeeking || isButtonPeeking)
	);

	const targetText = $derived.by<string>(() => {
		if (isTrickyDrillActive) return trickyDrillText;
		if (mode === 'codal') return activeProvision.text;
		if (mode === 'blitz') return blitzText;
		return activeCustomText;
	});

	const activeClozeWords = $derived.by<readonly string[]>(() => {
		if (!isGhostSupported) return [];
		if (mode === 'codal') return activeProvision.clozeWords;
		return extractAutoClozeWords(activeCustomText);
	});

	const activeClozeLowerSet = $derived<Set<string>>(
		new Set(activeClozeWords.map((w) => w.toLowerCase()))
	);

	// Map each space-separated word index to its parent legal phrase when in Blitz or Tricky Drill
	const phraseLabelByWordIndex = $derived.by<string[]>(() => {
		if (isTrickyDrillActive || mode === 'blitz') {
			const terms = isTrickyDrillActive ? trickyDrillSourceTerms : blitzTermsList;
			const mapping: string[] = [];
			for (const term of terms) {
				const parts = term.split(/\s+/).filter(Boolean);
				for (let i = 0; i < parts.length; i++) {
					mapping.push(term);
				}
			}
			return mapping;
		}
		return [];
	});

	const wordSegments = $derived.by<WordSegment[]>(() => {
		const text = targetText;
		if (!text) return [];
		const rawWords = text.split(' ');
		const segments: WordSegment[] = [];
		let cursor = 0;

		for (let wIdx = 0; wIdx < rawWords.length; wIdx++) {
			const rawWord = rawWords[wIdx];
			const cleanWord = rawWord.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '') || rawWord;
			const isClozeWord = activeClozeLowerSet.has(cleanWord.toLowerCase());
			const trickyLabel = phraseLabelByWordIndex[wIdx] ?? cleanWord;

			let seenFirstLetter = false;
			const chars: CharMeta[] = [];

			for (let i = 0; i < rawWord.length; i++) {
				const ch = rawWord[i];
				const isAlpha = /[A-Za-z]/.test(ch);
				let maskedInL3 = false;
				if (isAlpha) {
					if (!seenFirstLetter) {
						seenFirstLetter = true;
						maskedInL3 = false;
					} else {
						maskedInL3 = true;
					}
				}
				chars.push({
					index: cursor,
					expected: ch,
					maskedInL2: isClozeWord && isAlpha,
					maskedInL3
				});
				cursor += 1;
			}

			let spaceChar: CharMeta | null = null;
			if (wIdx < rawWords.length - 1) {
				spaceChar = {
					index: cursor,
					expected: ' ',
					maskedInL2: false,
					maskedInL3: false
				};
				cursor += 1;
			}

			segments.push({
				wordIndex: wIdx,
				cleanWord,
				trickyLabel,
				chars,
				spaceChar
			});
		}

		return segments;
	});

	// Fast lookup from character index -> tricky word/phrase label
	const charIndexToTrickyLabel = $derived.by<string[]>(() => {
		const lookup = new Array<string>(targetText.length);
		for (const seg of wordSegments) {
			for (const c of seg.chars) {
				lookup[c.index] = seg.trickyLabel;
			}
			if (seg.spaceChar) {
				lookup[seg.spaceChar.index] = seg.trickyLabel;
			}
		}
		return lookup;
	});

	const correctTypedCharsCount = $derived.by<number>(() => {
		let count = 0;
		const len = Math.min(typedText.length, targetText.length);
		for (let i = 0; i < len; i++) {
			if (typedText[i] === targetText[i]) count += 1;
		}
		return count;
	});

	const liveWpm = $derived.by<number>(() => {
		if (runPhase === 'idle' || elapsedMs < 350) return 0;
		const minutes = Math.max(elapsedMs / 1000, 0.5) / 60;
		return Math.round(correctTypedCharsCount / 5 / minutes);
	});

	const liveAccuracyPct = $derived<number>(
		totalKeystrokes > 0 ? Math.round((correctKeystrokes / totalKeystrokes) * 100) : 100
	);

	const progressPct = $derived<number>(
		targetText.length > 0 ? Math.min(100, Math.round((typedText.length / targetText.length) * 100)) : 0
	);

	const blitzRemainingSec = $derived<number>(
		Math.max(0, Math.ceil(blitzDuration - elapsedMs / 1000))
	);

	// ---- Stream Builders ----
	function buildInitialBlitzStream(): void {
		const initialBatch = shuffleTerms(LEGAL_SPELLING_WORDS).slice(0, 36);
		blitzTermsList = initialBatch;
		blitzText = initialBatch.join(' ');
	}

	function appendMoreBlitzWordsIfNeeded(currentTypedLength: number): void {
		if (isTrickyDrillActive || mode !== 'blitz') return;
		if (blitzText.length - currentTypedLength > 150) return;
		const extraBatch = shuffleTerms(LEGAL_SPELLING_WORDS).slice(0, 26);
		blitzTermsList = [...blitzTermsList, ...extraBatch];
		blitzText = `${blitzText} ${extraBatch.join(' ')}`;
	}

	// Initialize Blitz stream upfront so switching to Blitz is instant
	buildInitialBlitzStream();

	// ---- Timer & Lifecycle Helpers ----
	function stopTimer(): void {
		if (timerId !== null) {
			clearInterval(timerId);
			timerId = null;
		}
	}

	function clearTabArmed(): void {
		tabArmed = false;
		if (tabArmTimeoutId !== null) {
			clearTimeout(tabArmTimeoutId);
			tabArmTimeoutId = null;
		}
	}

	function armTabShortcut(): void {
		clearTabArmed();
		tabArmed = true;
		tabArmTimeoutId = setTimeout(() => {
			tabArmed = false;
			tabArmTimeoutId = null;
		}, 1600);
	}

	function focusTypingInput(): void {
		if (runPhase === 'finished') return;
		const el = hiddenInputEl;
		if (!el) return;
		el.focus({ preventScroll: true });
		const end = typedText.length;
		try {
			el.setSelectionRange(end, end);
		} catch {
			// Ignore unsupported selection calls
		}
	}

	function updateCaretPosition(): void {
		const container = wordsContainerEl;
		if (!container) return;

		const idx = typedText.length;
		const totalLen = targetText.length;

		if (totalLen === 0) {
			caretX = 0;
			caretY = 4;
			return;
		}

		if (idx < totalLen) {
			const span = container.querySelector<HTMLElement>(`[data-char-idx="${idx}"]`);
			if (span) {
				caretX = span.offsetLeft;
				caretY = span.offsetTop + 2;
				caretH = Math.max(22, span.offsetHeight - 4);
				keepCaretVisibleInViewport(span.offsetTop, span.offsetHeight);
				return;
			}
		} else {
			const lastSpan = container.querySelector<HTMLElement>(`[data-char-idx="${totalLen - 1}"]`);
			if (lastSpan) {
				caretX = lastSpan.offsetLeft + lastSpan.offsetWidth;
				caretY = lastSpan.offsetTop + 2;
				caretH = Math.max(22, lastSpan.offsetHeight - 4);
				keepCaretVisibleInViewport(lastSpan.offsetTop, lastSpan.offsetHeight);
			}
		}
	}

	function keepCaretVisibleInViewport(charTop: number, charHeight: number): void {
		const vp = typingViewportEl;
		if (!vp) return;
		const desiredTop = charTop - vp.clientHeight * 0.36 + charHeight * 0.5;
		const clampedTop = Math.max(0, Math.min(vp.scrollHeight - vp.clientHeight, desiredTop));
		if (Math.abs(vp.scrollTop - clampedTop) > charHeight * 0.55) {
			vp.scrollTo({ top: clampedTop, behavior: 'smooth' });
		}
	}

	$effect(() => {
		// Recompute caret coordinates whenever typedText, targetText, or ghostLevel changes
		void typedText.length;
		void targetText;
		void effectiveGhostLevel;
		void tick().then(() => {
			updateCaretPosition();
		});
	});

	function resetRun(options?: { reshuffleBlitz?: boolean; focus?: boolean }): void {
		stopTimer();
		clearTabArmed();
		runPhase = 'idle';
		typedText = '';
		startedAtMs = 0;
		elapsedMs = 0;
		totalKeystrokes = 0;
		correctKeystrokes = 0;
		peeksUsed = 0;
		isAltPeeking = false;
		isButtonPeeking = false;
		mistakeLabels = [];
		lastRunSummary = null;
		lastCountdownSecondBeeped = null;

		if (options?.reshuffleBlitz && mode === 'blitz' && !isTrickyDrillActive) {
			buildInitialBlitzStream();
		}

		if (hiddenInputEl) {
			hiddenInputEl.value = '';
		}
		if (typingViewportEl) {
			typingViewportEl.scrollTop = 0;
		}

		void tick().then(() => {
			updateCaretPosition();
			if (options?.focus !== false) {
				focusTypingInput();
			}
		});
	}

	function startRunClock(): void {
		stopTimer();
		startedAtMs = performance.now();
		elapsedMs = 0;
		runPhase = 'running';
		lastCountdownSecondBeeped = null;

		timerId = setInterval(() => {
			if (runPhase !== 'running') return;
			const now = performance.now();
			const nextElapsed = now - startedAtMs;
			elapsedMs = nextElapsed;

			if (!isTrickyDrillActive && mode === 'blitz') {
				const remSec = Math.ceil(blitzDuration - nextElapsed / 1000);
				if (remSec >= 1 && remSec <= 3 && lastCountdownSecondBeeped !== remSec) {
					lastCountdownSecondBeeped = remSec;
					playCountdownTick(remSec === 1);
				}
				if (nextElapsed >= blitzDuration * 1000) {
					elapsedMs = blitzDuration * 1000;
					finishRun();
				}
			}
		}, 60);
	}

	function finishRun(): void {
		if (runPhase === 'finished') return;
		const finalElapsedMs =
			!isTrickyDrillActive && mode === 'blitz'
				? blitzDuration * 1000
				: Math.max(250, startedAtMs > 0 ? performance.now() - startedAtMs : elapsedMs);

		stopTimer();
		clearTabArmed();
		isAltPeeking = false;
		isButtonPeeking = false;
		elapsedMs = finalElapsedMs;
		runPhase = 'finished';

		let finalCorrectChars = 0;
		const len = Math.min(typedText.length, targetText.length);
		for (let i = 0; i < len; i++) {
			if (typedText[i] === targetText[i]) finalCorrectChars += 1;
		}

		const elapsedSec = finalElapsedMs / 1000;
		const minutes = Math.max(elapsedSec, 0.5) / 60;
		const finalWpm = Math.round(finalCorrectChars / 5 / minutes);
		const finalAcc =
			totalKeystrokes > 0 ? Math.round((correctKeystrokes / totalKeystrokes) * 100) : 100;
		const wordsTyped = Math.max(1, Math.round(finalCorrectChars / 5));

		const { stats, isNewBestWpm } = recordJurisTypeResult({
			wpm: finalWpm,
			accuracyPct: finalAcc,
			wordsTyped
		});
		typeStats = stats;

		let modeLabel = 'Codal Sprint';
		let citationLabel = activeProvision.citation;
		let titleLabel = activeProvision.title;

		if (isTrickyDrillActive) {
			modeLabel = 'Tricky Words Drill';
			citationLabel = `${trickyDrillSourceTerms.length} Terms Drilled`;
			titleLabel = 'Targeted Mistake Recovery';
		} else if (mode === 'blitz') {
			modeLabel = `Spelling Blitz (${blitzDuration}s)`;
			citationLabel = 'Philippine Bar Spelling & Latin Bank';
			titleLabel = `${blitzDuration}-Second Timed Stream`;
		} else if (mode === 'custom') {
			modeLabel = 'Custom Sandbox';
			citationLabel = activeCustomCitation.trim() || 'Custom Provision';
			titleLabel = activeCustomTitle.trim() || 'Pasted Legal Excerpt';
		}

		lastRunSummary = {
			wpm: finalWpm,
			accuracyPct: finalAcc,
			elapsedSec,
			correctChars: finalCorrectChars,
			totalKeystrokes,
			correctKeystrokes,
			wordsTyped,
			ghostLevel: effectiveGhostLevel,
			peeksUsed,
			trickyWords: [...mistakeLabels],
			isNewBestWpm,
			modeLabel,
			citationLabel,
			titleLabel,
			completedText: targetText
		};

		playTypingComplete();
	}

	function recordMistakeAtIndex(charIdx: number): void {
		const label = charIndexToTrickyLabel[charIdx];
		if (!label) return;
		const cleaned = label.trim();
		if (!cleaned) return;
		if (!mistakeLabels.includes(cleaned)) {
			mistakeLabels = [...mistakeLabels, cleaned];
		}
	}

	function handleInputEvent(e: Event & { currentTarget: HTMLInputElement }): void {
		const input = e.currentTarget;
		if (runPhase === 'finished') {
			input.value = typedText;
			return;
		}

		const prev = typedText;
		const normalized = normalizeLiveInputChars(input.value).slice(0, targetText.length);

		if (normalized === prev) {
			input.value = prev;
			return;
		}

		if (runPhase === 'idle' && normalized.length > 0) {
			startRunClock();
		}

		if (normalized.length > prev.length) {
			// Handle 1 or more newly inserted characters cleanly (desktop & mobile virtual keyboards)
			let divergedFrom = prev.length;
			for (let i = 0; i < prev.length; i++) {
				if (prev[i] !== normalized[i]) {
					divergedFrom = i;
					break;
				}
			}

			let lastCharWasCorrect = true;
			for (let idx = divergedFrom; idx < normalized.length; idx++) {
				totalKeystrokes += 1;
				const isMatch = normalized[idx] === targetText[idx];
				if (isMatch) {
					correctKeystrokes += 1;
					lastCharWasCorrect = true;
				} else {
					lastCharWasCorrect = false;
					recordMistakeAtIndex(idx);
				}
			}

			if (lastCharWasCorrect) {
				playKeyClick();
			} else {
				playKeyError();
			}
		} else {
			// Backspace / deletion
			playKeyClick();
		}

		typedText = normalized;
		input.value = normalized;
		try {
			input.setSelectionRange(normalized.length, normalized.length);
		} catch {
			// Ignore selection errors
		}

		if (!isTrickyDrillActive && mode === 'blitz') {
			appendMoreBlitzWordsIfNeeded(normalized.length);
		} else if (normalized.length >= targetText.length && targetText.length > 0) {
			finishRun();
		}
	}

	function handleInputKeydown(e: KeyboardEvent & { currentTarget: HTMLInputElement }): void {
		if (
			e.key === 'ArrowLeft' ||
			e.key === 'ArrowRight' ||
			e.key === 'ArrowUp' ||
			e.key === 'ArrowDown' ||
			e.key === 'Home' ||
			e.key === 'End' ||
			e.key === 'PageUp' ||
			e.key === 'PageDown'
		) {
			e.preventDefault();
			const end = typedText.length;
			try {
				e.currentTarget.setSelectionRange(end, end);
			} catch {
				// Ignore
			}
			return;
		}

		if (e.key === 'Enter') {
			e.preventDefault();
			if (tabArmed) {
				resetRun({ reshuffleBlitz: mode === 'blitz', focus: true });
			}
		}
	}

	function isFormControlTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		if (target === hiddenInputEl) return false;
		const tag = target.tagName;
		return tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && target !== hiddenInputEl);
	}

	function handleGlobalKeydown(e: KeyboardEvent): void {
		if (isFormControlTarget(e.target)) return;

		if (e.key === 'Alt' && effectiveGhostLevel > 1 && runPhase !== 'finished') {
			e.preventDefault();
			if (!isAltPeeking) {
				isAltPeeking = true;
				peeksUsed += 1;
			}
			return;
		}

		if (e.key === 'Escape') {
			e.preventDefault();
			resetRun({ reshuffleBlitz: mode === 'blitz', focus: true });
			return;
		}

		if (e.key === 'Tab') {
			e.preventDefault();
			armTabShortcut();
			if (runPhase !== 'finished') {
				focusTypingInput();
			}
			return;
		}

		if (e.key === 'Enter' && tabArmed) {
			e.preventDefault();
			resetRun({ reshuffleBlitz: mode === 'blitz', focus: true });
			return;
		}
	}

	function handleGlobalKeyup(e: KeyboardEvent): void {
		if (e.key === 'Alt' && isAltPeeking) {
			isAltPeeking = false;
		}
	}

	function handleWindowBlur(): void {
		isAltPeeking = false;
		isButtonPeeking = false;
	}

	function startButtonPeek(e: PointerEvent): void {
		e.preventDefault();
		if (effectiveGhostLevel <= 1 || runPhase === 'finished') return;
		if (!isButtonPeeking) {
			isButtonPeeking = true;
			peeksUsed += 1;
		}
		focusTypingInput();
	}

	function stopButtonPeek(): void {
		isButtonPeeking = false;
	}

	// ---- Mode & Provision Actions ----
	function switchMode(nextMode: TypingMode): void {
		isTrickyDrillActive = false;
		mode = nextMode;
		if (nextMode === 'blitz') {
			buildInitialBlitzStream();
		}
		if (nextMode === 'custom' && !activeCustomText.trim()) {
			showCustomEditor = true;
		}
		resetRun({ focus: nextMode !== 'custom' || !showCustomEditor });
	}

	function selectCategory(cat: 'all' | CodalCategory): void {
		isTrickyDrillActive = false;
		selectedCategory = cat;
		const matching =
			cat === 'all' ? CODAL_PROVISIONS : CODAL_PROVISIONS.filter((p) => p.category === cat);
		if (!matching.some((p) => p.id === selectedProvisionId) && matching.length > 0) {
			selectedProvisionId = matching[0].id;
		}
		resetRun({ focus: true });
	}

	function pickNextRandomProvision(): void {
		isTrickyDrillActive = false;
		const pool = filteredProvisions;
		if (pool.length === 0) return;
		if (pool.length === 1) {
			selectedProvisionId = pool[0].id;
			resetRun({ focus: true });
			return;
		}
		const candidates = pool.filter((p) => p.id !== activeProvision.id);
		const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
		selectedProvisionId = picked.id;
		resetRun({ focus: true });
	}

	function selectGhostLevel(lvl: GhostLevel): void {
		ghostLevel = lvl;
		resetRun({ focus: true });
	}

	function selectBlitzDuration(dur: BlitzDuration): void {
		blitzDuration = dur;
		resetRun({ reshuffleBlitz: true, focus: true });
	}

	function launchCustomDraft(): void {
		const cleaned = normalizedCustomDraft;
		if (!cleaned) return;
		isTrickyDrillActive = false;
		mode = 'custom';
		activeCustomCitation = normalizeToTypeableAscii(customCitationInput, 100) || 'Custom Provision';
		activeCustomTitle = normalizeToTypeableAscii(customTitleInput, 120) || 'Pasted Legal Excerpt';
		activeCustomText = cleaned;
		showCustomEditor = false;
		resetRun({ focus: true });
	}

	function saveCurrentCustomSnippet(): void {
		const cleaned = normalizedCustomDraft;
		if (!cleaned) return;
		const citation = normalizeToTypeableAscii(customCitationInput, 100) || 'Custom Provision';
		const title = normalizeToTypeableAscii(customTitleInput, 120) || 'Saved Legal Excerpt';

		const newSnippet: CustomSnippet = {
			id: `snip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			citation,
			title,
			text: cleaned,
			createdAt: Date.now()
		};

		const updated = [newSnippet, ...savedSnippets].slice(0, 30);
		savedSnippets = updated;
		persistCustomSnippets(updated);

		activeCustomCitation = citation;
		activeCustomTitle = title;
		activeCustomText = cleaned;

		if (saveNoticeTimeoutId) clearTimeout(saveNoticeTimeoutId);
		snippetSaveNotice = 'Saved to My Snippets!';
		saveNoticeTimeoutId = setTimeout(() => {
			snippetSaveNotice = null;
			saveNoticeTimeoutId = null;
		}, 2400);
	}

	function loadSavedSnippet(snippet: CustomSnippet): void {
		isTrickyDrillActive = false;
		mode = 'custom';
		customCitationInput = snippet.citation;
		customTitleInput = snippet.title;
		customRawTextInput = snippet.text;
		activeCustomCitation = snippet.citation;
		activeCustomTitle = snippet.title;
		activeCustomText = snippet.text;
		showCustomEditor = false;
		resetRun({ focus: true });
	}

	function deleteSavedSnippet(id: string): void {
		const updated = savedSnippets.filter((s) => s.id !== id);
		savedSnippets = updated;
		persistCustomSnippets(updated);
	}

	function launchTrickyWordsDrill(words: readonly string[]): void {
		if (words.length === 0) return;
		const unique = Array.from(new Set(words.map((w) => normalizeToTypeableAscii(w, 80)).filter(Boolean)));
		if (unique.length === 0) return;

		// Build a punchy 12-18 item repetition drill so the player builds muscle memory on missed terms
		const targetCount = Math.max(10, Math.min(18, unique.length * 3));
		const drillTerms: string[] = [];
		while (drillTerms.length < targetCount) {
			drillTerms.push(...shuffleTerms(unique));
		}
		const trimmedTerms = drillTerms.slice(0, targetCount);

		trickyDrillSourceTerms = trimmedTerms;
		trickyDrillText = trimmedTerms.join(' ');
		isTrickyDrillActive = true;
		resetRun({ focus: true });
	}

	function exitTrickyWordsDrill(): void {
		isTrickyDrillActive = false;
		resetRun({ reshuffleBlitz: mode === 'blitz', focus: true });
	}

	function handleNextAfterResults(): void {
		if (isTrickyDrillActive) {
			exitTrickyWordsDrill();
			return;
		}
		if (mode === 'codal') {
			pickNextRandomProvision();
			return;
		}
		if (mode === 'blitz') {
			resetRun({ reshuffleBlitz: true, focus: true });
			return;
		}
		// Custom mode: reopen editor or cycle saved snippets if multiple exist
		if (savedSnippets.length > 1) {
			const currIdx = savedSnippets.findIndex((s) => s.text === activeCustomText);
			const nextSnippet = savedSnippets[(currIdx + 1) % savedSnippets.length];
			loadSavedSnippet(nextSnippet);
		} else {
			showCustomEditor = true;
			resetRun({ focus: false });
		}
	}

	function toggleMute(): void {
		const next = !muted;
		muted = next;
		setArcadeMuted(next);
		if (next) {
			silenceArcadeAudio();
		} else {
			playKeyClick();
		}
	}

	function formatClock(totalSeconds: number): string {
		const safe = Math.max(0, Math.floor(totalSeconds));
		const mins = Math.floor(safe / 60);
		const secs = safe % 60;
		return `${mins}:${String(secs).padStart(2, '0')}`;
	}

	function ghostLevelLabel(lvl: GhostLevel): string {
		if (lvl === 1) return 'Level 1: Copy';
		if (lvl === 2) return 'Level 2: Cloze Recall';
		return 'Level 3: First-Letter Recall';
	}

	onMount(() => {
		typeStats = loadJurisTypeStats();
		if (wordsContainerEl && typeof ResizeObserver !== 'undefined') {
			resizeObserver = new ResizeObserver(() => {
				updateCaretPosition();
			});
			resizeObserver.observe(wordsContainerEl);
		}
		updateCaretPosition();
		focusTypingInput();
	});

	onDestroy(() => {
		stopTimer();
		clearTabArmed();
		if (saveNoticeTimeoutId) clearTimeout(saveNoticeTimeoutId);
		resizeObserver?.disconnect();
		silenceArcadeAudio();
	});
</script>

<svelte:head>
	<title>Juris Type — Juris Arcade · Juris Lord</title>
</svelte:head>

<svelte:window
	onkeydown={handleGlobalKeydown}
	onkeyup={handleGlobalKeyup}
	onblur={handleWindowBlur}
/>

<div class="mx-auto flex max-w-[74rem] flex-col gap-5 px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
	<!-- ===================================================================== -->
	<!-- HEADER & LIFETIME STATS                                               -->
	<!-- ===================================================================== -->
	<div class="flex flex-col gap-3">
		<Breadcrumbs
			items={[
				{ label: 'Home', href: '/' },
				{ label: 'Arcade', href: '/arcade' },
				{ label: 'Juris Type' }
			]}
		/>

		<div class="flex flex-wrap items-end justify-between gap-4">
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#A560E8]/40 bg-[#F3E8FF] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#8930C9] uppercase dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]"
					>
						<Keyboard class="size-3.5" strokeWidth={2.5} /> Monkeytype-Style Law Trainer
					</span>
					<span
						class="inline-flex items-center gap-1 rounded-full border-2 border-[#E5B400]/45 bg-[#FFF5CC] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#946200] uppercase dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
					>
						<Sparkles class="size-3" strokeWidth={2.5} /> {CODAL_PROVISIONS.length} Codals · {LEGAL_SPELLING_WORDS.length} Legal Traps
					</span>
				</div>

				<div class="flex items-center gap-3">
					<div
						class="hidden size-11 shrink-0 place-items-center rounded-2xl border-2 border-[#A560E8]/40 bg-[#F3E8FF]/80 sm:grid dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/15"
					>
						<PixelSprite
							matrix={KEYBOARD_CODAL_SPRITE}
							scale={2}
							inkOverride="#8442C2"
							midOverride="#CE82FF"
						/>
					</div>
					<div>
						<h1 class="font-brand text-3xl leading-tight font-extrabold sm:text-4xl">
							Juris <span class="text-[#A560E8] dark:text-[#CE82FF]">Type</span>
						</h1>
						<p class="max-w-2xl text-sm font-semibold text-muted-foreground sm:text-base">
							Build bar-exam typing speed &amp; verbatim codal recall with <strong class="text-[#8930C9] dark:text-[#DDA6FF]">3-Level Ghost Mode</strong>, Legal Spelling Blitz, and Paste-Any-Provision drills.
						</p>
					</div>
				</div>
			</div>

			<!-- Best WPM Stat Pill + SFX Toggle -->
			<div class="flex flex-wrap items-center gap-2.5">
				<div
					class="inline-flex h-11 items-center gap-2.5 rounded-2xl border-2 border-[#8442C2] border-b-4 bg-[#F3E8FF] px-4 text-xs font-extrabold tracking-wider text-[#8930C9] uppercase tabular-nums dark:border-[#CE82FF]/50 dark:bg-[#CE82FF]/15 dark:text-[#DDA6FF]"
					title="Juris Type lifetime best stats"
				>
					<Trophy class="size-4 shrink-0 text-[#E5A000] dark:text-[#FFD633]" strokeWidth={2.5} />
					<span>Best <strong class="font-mono text-sm font-black">{typeStats.bestWpm}</strong> WPM</span>
					{#if typeStats.provisionsCompleted > 0}
						<span class="border-l-2 border-[#8442C2]/25 pl-2 font-mono font-black dark:border-[#CE82FF]/35">
							{typeStats.provisionsCompleted} {typeStats.provisionsCompleted === 1 ? 'Run' : 'Runs'}
						</span>
					{/if}
				</div>

				<button
					type="button"
					onclick={toggleMute}
					aria-pressed={!muted}
					aria-label={muted ? 'Unmute typing audio' : 'Mute typing audio'}
					class={cn(
						'inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 px-3.5 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
						muted
							? 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-400'
							: 'border-[#46A302] bg-[#D7FFB8] text-[#46A302] hover:brightness-98 dark:border-[#58CC02]/60 dark:bg-[#58CC02]/20 dark:text-[#7BE328]'
					)}
				>
					{#if muted}
						<VolumeX class="size-4" strokeWidth={2.5} /> SFX Off
					{:else}
						<Volume2 class="size-4" strokeWidth={2.5} /> Key SFX
					{/if}
				</button>
			</div>
		</div>
	</div>

	<!-- Shared In-Game Quick-Switch Bar -->
	<ArcadeInGameNav currentGameId="juris-type" />

	<!-- ===================================================================== -->
	<!-- MODE SELECTOR (3 TACTILE TABS) & CONFIGURATION DECK                   -->
	<!-- ===================================================================== -->
	<section
		aria-label="Juris Type mode and provision controls"
		class="flex flex-col gap-4 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-4 sm:p-5 dark:border-[#2B434E]"
	>
		<!-- Top Row: 3 Tactile Mode Tabs + Ghost Mode 3-Pill Selector -->
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div role="tablist" aria-label="Typing game modes" class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					role="tab"
					aria-selected={!isTrickyDrillActive && mode === 'codal'}
					onclick={() => switchMode('codal')}
					class={cn(
						'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 px-4 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
						!isTrickyDrillActive && mode === 'codal'
							? 'border-[#8442C2] bg-[#A560E8] text-white'
							: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200'
					)}
				>
					<span aria-hidden="true">📜</span> Codal Sprint
				</button>

				<button
					type="button"
					role="tab"
					aria-selected={!isTrickyDrillActive && mode === 'blitz'}
					onclick={() => switchMode('blitz')}
					class={cn(
						'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 px-4 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
						!isTrickyDrillActive && mode === 'blitz'
							? 'border-[#E5A000] bg-[#FFC800] text-[#5C3D00]'
							: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200'
					)}
				>
					<span aria-hidden="true">⚡</span> Spelling Blitz
				</button>

				<button
					type="button"
					role="tab"
					aria-selected={!isTrickyDrillActive && mode === 'custom'}
					onclick={() => switchMode('custom')}
					class={cn(
						'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 px-4 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
						!isTrickyDrillActive && mode === 'custom'
							? 'border-[#1899D6] bg-[#1CB0F6] text-white'
							: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200'
					)}
				>
					<span aria-hidden="true">✍️</span> Custom Sandbox
				</button>
			</div>

			<!-- Ghost Mode 3-Pill Selector (Active in Codal Sprint & Custom Sandbox; Default: Level 1) -->
			{#if isGhostSupported}
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase">
						Ghost Mode:
					</span>
					<div
						role="group"
						aria-label="Ghost Mode memorization level"
						class="flex flex-wrap items-center gap-1.5"
					>
						<button
							type="button"
							aria-pressed={ghostLevel === 1}
							onclick={() => selectGhostLevel(1)}
							class={cn(
								'inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border-2 border-b-[3px] px-3 text-[0.72rem] font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
								ghostLevel === 1
									? 'border-[#46A302] bg-[#58CC02] text-white'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							Level 1: Copy
						</button>

						<button
							type="button"
							aria-pressed={ghostLevel === 2}
							onclick={() => selectGhostLevel(2)}
							class={cn(
								'inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border-2 border-b-[3px] px-3 text-[0.72rem] font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
								ghostLevel === 2
									? 'border-[#8442C2] bg-[#A560E8] text-white'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							Level 2: Cloze Recall
						</button>

						<button
							type="button"
							aria-pressed={ghostLevel === 3}
							onclick={() => selectGhostLevel(3)}
							class={cn(
								'inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border-2 border-b-[3px] px-3 text-[0.72rem] font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
								ghostLevel === 3
									? 'border-[#E07D00] bg-[#FF9600] text-white'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							Level 3: First-Letter
						</button>
					</div>
				</div>
			{/if}
		</div>

		<!-- Active Tricky Words Mini-Drill Banner -->
		{#if isTrickyDrillActive}
			<div
				class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#EA2B2B]/40 bg-[#FFDFE0]/70 px-4 py-2.5 dark:border-[#FF4B4B]/40 dark:bg-[#FF4B4B]/15"
			>
				<div class="flex items-center gap-2 text-xs font-extrabold text-[#EA2B2B] dark:text-[#FF7C7C]">
					<Target class="size-4 shrink-0" strokeWidth={2.5} />
					<span>
						<strong>Tricky Words Mini-Drill:</strong> Drilling your missed legal terms until muscle memory locks in!
					</span>
				</div>
				<button
					type="button"
					onclick={exitTrickyWordsDrill}
					class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-[3px] border-slate-300 bg-white px-3 text-[0.7rem] font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:bg-slate-50 active:translate-y-0.5 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
				>
					← Exit Mini-Drill
				</button>
			</div>
		{:else if mode === 'codal'}
			<!-- Codal Sprint Filter Pills + Provision Dropdown + Next Random -->
			<div class="flex flex-col gap-3 border-t-2 border-slate-100 pt-3.5 dark:border-[#2B434E]">
				<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter codals by subject">
					{#each CODAL_CATEGORIES as cat (cat.id)}
						{@const activeCat = selectedCategory === cat.id}
						<button
							type="button"
							aria-pressed={activeCat}
							onclick={() => selectCategory(cat.id)}
							class={cn(
								'inline-flex h-8 cursor-pointer items-center rounded-xl border-2 px-3 text-[0.72rem] font-extrabold tracking-wide uppercase transition-colors',
								activeCat
									? 'border-[#8442C2] bg-[#F3E8FF] text-[#8930C9] dark:border-[#CE82FF] dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]'
									: 'border-slate-200 bg-slate-50/80 text-slate-600 hover:border-[#CE82FF]/60 dark:border-[#2B434E] dark:bg-[#131F24]/80 dark:text-slate-300'
							)}
						>
							{cat.shortLabel}
						</button>
					{/each}
				</div>

				<div class="flex flex-wrap items-center gap-2.5">
					<label class="min-w-0 flex-1">
						<span class="sr-only">Select Philippine codal provision</span>
						<select
							aria-label="Select Philippine codal provision"
							value={activeProvision.id}
							onchange={(e) => {
								selectedProvisionId = e.currentTarget.value;
								resetRun({ focus: true });
							}}
							class="h-10 w-full cursor-pointer rounded-xl border-2 border-slate-200 bg-white px-3 text-xs font-extrabold text-foreground sm:text-sm dark:border-[#2B434E] dark:bg-[#131F24]"
						>
							{#each filteredProvisions as prov (prov.id)}
								<option value={prov.id}>
									{prov.citation} — {prov.title} ({prov.text.split(' ').length}w)
								</option>
							{/each}
						</select>
					</label>

					<button
						type="button"
						onclick={pickNextRandomProvision}
						class="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-[3px] border-[#8442C2] bg-[#F3E8FF] px-3.5 text-xs font-extrabold tracking-wide text-[#8930C9] uppercase transition-all hover:brightness-97 active:translate-y-0.5 active:border-b-2 dark:border-[#CE82FF]/50 dark:bg-[#CE82FF]/18 dark:text-[#DDA6FF]"
					>
						<Shuffle class="size-3.5" strokeWidth={2.75} /> Next Random
					</button>
				</div>
			</div>
		{:else if mode === 'blitz'}
			<!-- Spelling Blitz 30s / 60s Controls -->
			<div
				class="flex flex-wrap items-center justify-between gap-3 border-t-2 border-slate-100 pt-3.5 dark:border-[#2B434E]"
			>
				<div class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
					<Flame class="size-4 shrink-0 text-[#E5A000] dark:text-[#FFD633]" strokeWidth={2.5} />
					<span>
						Continuous stream of <strong>{LEGAL_SPELLING_WORDS.length}</strong> Philippine Bar legal terms &amp; Latin maxims — auto-extends until time expires!
					</span>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<div role="group" aria-label="Spelling Blitz timer duration" class="flex items-center gap-1.5">
						<button
							type="button"
							aria-pressed={blitzDuration === 30}
							onclick={() => selectBlitzDuration(30)}
							class={cn(
								'inline-flex h-9 cursor-pointer items-center rounded-xl border-2 border-b-[3px] px-3.5 font-mono text-xs font-black uppercase transition-all active:translate-y-0.5 active:border-b-2',
								blitzDuration === 30
									? 'border-[#E5A000] bg-[#FFC800] text-[#5C3D00]'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							30s
						</button>
						<button
							type="button"
							aria-pressed={blitzDuration === 60}
							onclick={() => selectBlitzDuration(60)}
							class={cn(
								'inline-flex h-9 cursor-pointer items-center rounded-xl border-2 border-b-[3px] px-3.5 font-mono text-xs font-black uppercase transition-all active:translate-y-0.5 active:border-b-2',
								blitzDuration === 60
									? 'border-[#E5A000] bg-[#FFC800] text-[#5C3D00]'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							60s
						</button>
					</div>

					<button
						type="button"
						onclick={() => resetRun({ reshuffleBlitz: true, focus: true })}
						class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-[3px] border-slate-200 bg-white px-3 text-xs font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:bg-slate-50 active:translate-y-0.5 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
					>
						<Shuffle class="size-3.5" strokeWidth={2.5} /> Reshuffle Words
					</button>
				</div>
			</div>
		{:else if mode === 'custom'}
			<!-- Custom Sandbox ("Paste Any Provision") Drawer & Saved Snippets -->
			<div class="flex flex-col gap-3.5 border-t-2 border-slate-100 pt-3.5 dark:border-[#2B434E]">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
						<PenTool class="size-4 shrink-0 text-[#1899D6] dark:text-[#66D1FF]" strokeWidth={2.5} />
						<span>
							Paste any 2nd Sem codal article, case doctrine, or syllabus note (auto-converts curly quotes &amp; em-dashes to clean ASCII).
						</span>
					</div>

					<button
						type="button"
						onclick={() => (showCustomEditor = !showCustomEditor)}
						class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#1899D6]/40 bg-[#DDF4FF]/70 px-3 text-[0.7rem] font-extrabold tracking-wide text-[#1899D6] uppercase transition-colors hover:bg-[#DDF4FF] dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/15 dark:text-[#66D1FF]"
					>
						<FileText class="size-3.5" strokeWidth={2.5} />
						{showCustomEditor ? 'Hide Snippet Editor' : 'Paste / Edit Provision'}
					</button>
				</div>

				{#if showCustomEditor}
					<div
						class="flex flex-col gap-3 rounded-2xl border-2 border-slate-200/90 bg-slate-50/80 p-4 dark:border-[#2B434E] dark:bg-[#131F24]/80"
					>
						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<label class="flex flex-col gap-1">
								<span class="text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
									Citation (Optional)
								</span>
								<input
									type="text"
									maxlength="100"
									bind:value={customCitationInput}
									placeholder="e.g., Civil Code, Art. 1458"
									class="h-10 rounded-xl border-2 border-slate-200 bg-white px-3 text-xs font-bold text-foreground sm:text-sm dark:border-[#2B434E] dark:bg-[#1A2C34]"
								/>
							</label>

							<label class="flex flex-col gap-1">
								<span class="text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
									Provision / Doctrine Title (Optional)
								</span>
								<input
									type="text"
									maxlength="120"
									bind:value={customTitleInput}
									placeholder="e.g., Contract of Sale"
									class="h-10 rounded-xl border-2 border-slate-200 bg-white px-3 text-xs font-bold text-foreground sm:text-sm dark:border-[#2B434E] dark:bg-[#1A2C34]"
								/>
							</label>
						</div>

						<label class="flex flex-col gap-1">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<span class="text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
									Provision or Case Doctrine Text (Up to 2,000 chars)
								</span>
								<span class="font-mono text-[0.7rem] font-bold text-muted-foreground tabular-nums">
									{normalizedCustomDraft.length} / 2,000 ASCII chars
									{#if normalizedCustomDraft.length > 0}
										· {normalizedCustomDraft.split(' ').length} words
									{/if}
								</span>
							</div>
							<textarea
								rows="4"
								maxlength="2400"
								bind:value={customRawTextInput}
								placeholder="Paste any Philippine codal article, Supreme Court doctrine, or bar reviewer excerpt here..."
								class="w-full rounded-xl border-2 border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-foreground sm:text-sm dark:border-[#2B434E] dark:bg-[#1A2C34]"
							></textarea>
						</label>

						<div class="flex flex-wrap items-center justify-between gap-2.5">
							<div class="flex flex-wrap items-center gap-2">
								<button
									type="button"
									disabled={normalizedCustomDraft.length === 0}
									onclick={launchCustomDraft}
									class="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:brightness-96 active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
								>
									<Zap class="size-3.5" strokeWidth={2.75} /> Launch in Typing Canvas
								</button>

								<button
									type="button"
									disabled={normalizedCustomDraft.length === 0}
									onclick={saveCurrentCustomSnippet}
									class="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 border-[#46A302] bg-[#58CC02] px-4 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:brightness-96 active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
								>
									<Save class="size-3.5" strokeWidth={2.5} /> Save to My Snippets
								</button>

								{#if snippetSaveNotice}
									<span
										class="inline-flex items-center gap-1 rounded-full bg-[#D7FFB8] px-2.5 py-1 text-xs font-extrabold text-[#3F8D02] dark:bg-[#58CC02]/20 dark:text-[#7BE328]"
									>
										<CheckCircle2 class="size-3.5" strokeWidth={2.75} /> {snippetSaveNotice}
									</span>
								{/if}
							</div>

							<div class="flex items-center gap-2">
								<button
									type="button"
									onclick={() => {
										customCitationInput = '';
										customTitleInput = '';
										customRawTextInput = '';
									}}
									class="inline-flex h-8 cursor-pointer items-center rounded-xl border border-slate-300 bg-white px-2.5 text-[0.7rem] font-extrabold text-slate-600 uppercase hover:bg-slate-100 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300"
								>
									Clear
								</button>
								<button
									type="button"
									onclick={() => {
										customCitationInput = SAMPLE_CUSTOM_CITATION;
										customTitleInput = SAMPLE_CUSTOM_TITLE;
										customRawTextInput = SAMPLE_CUSTOM_TEXT;
									}}
									class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-[0.7rem] font-extrabold text-slate-600 uppercase hover:bg-slate-100 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300"
								>
									<Plus class="size-3" strokeWidth={2.75} /> Sample Art. 1458
								</button>
							</div>
						</div>
					</div>
				{/if}

				<!-- Saved Custom Snippets Shelf -->
				{#if savedSnippets.length > 0}
					<div class="flex flex-col gap-2">
						<div class="flex items-center justify-between">
							<span class="text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase">
								My Saved Snippets ({savedSnippets.length})
							</span>
						</div>
						<div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
							{#each savedSnippets as snip (snip.id)}
								{@const isActiveSnip = activeCustomText === snip.text && activeCustomCitation === snip.citation}
								<div
									class={cn(
										'flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 text-xs transition-colors',
										isActiveSnip
											? 'border-[#1899D6] bg-[#DDF4FF]/60 dark:border-[#1CB0F6] dark:bg-[#1CB0F6]/15'
											: 'border-slate-200 bg-white dark:border-[#2B434E] dark:bg-[#131F24]/70'
									)}
								>
									<button
										type="button"
										onclick={() => loadSavedSnippet(snip)}
										class="min-w-0 flex-1 cursor-pointer text-left"
									>
										<p class="truncate font-mono text-[0.68rem] font-black text-[#1899D6] uppercase dark:text-[#66D1FF]">
											{snip.citation}
										</p>
										<p class="truncate font-extrabold text-foreground">
											{snip.title}
										</p>
										<p class="truncate text-[0.68rem] font-semibold text-muted-foreground">
											{snip.text.split(' ').length} words · Click to drill
										</p>
									</button>
									<button
										type="button"
										aria-label={`Delete saved snippet ${snip.title}`}
										onclick={() => deleteSavedSnippet(snip.id)}
										class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-slate-200 text-slate-400 transition-colors hover:border-[#FF4B4B] hover:bg-[#FFDFE0]/60 hover:text-[#EA2B2B] dark:border-[#2B434E] dark:hover:bg-[#FF4B4B]/20"
									>
										<Trash2 class="size-3.5" strokeWidth={2.5} />
									</button>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		{/if}
	</section>

	<!-- ===================================================================== -->
	<!-- MONKEYTYPE-STYLE LIVE TELEMETRY & TYPING CANVAS                       -->
	<!-- ===================================================================== -->
	{#if runPhase !== 'finished'}
		<section
			aria-label="Typing canvas"
			class="relative flex flex-col overflow-hidden rounded-3xl border-2 border-b-4 border-slate-200 bg-card shadow-xs dark:border-[#2B434E]"
		>
			<!-- Top Progress Bar -->
			<div class="h-1.5 w-full bg-slate-100 dark:bg-[#131F24]">
				{#if !isTrickyDrillActive && mode === 'blitz'}
					{@const timePct =
						runPhase === 'idle'
							? 100
							: Math.max(0, Math.min(100, ((blitzDuration * 1000 - elapsedMs) / (blitzDuration * 1000)) * 100))}
					<div
						class={cn(
							'h-full transition-[width] duration-75',
							blitzRemainingSec <= 5 ? 'bg-[#FF4B4B]' : 'bg-[#FFC800]'
						)}
						style={`width: ${timePct}%;`}
					></div>
				{:else}
					<div
						class="h-full bg-[#A560E8] transition-[width] duration-75 dark:bg-[#CE82FF]"
						style={`width: ${progressPct}%;`}
					></div>
				{/if}
			</div>

			<!-- Live HUD Strip -->
			<div
				class="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6 dark:border-[#2B434E] dark:bg-[#15242B]"
			>
				<div class="flex flex-wrap items-center gap-4 sm:gap-7">
					<!-- Live WPM -->
					<div class="flex items-baseline gap-1.5">
						<span class="font-mono text-2xl font-black text-[#8930C9] tabular-nums sm:text-3xl dark:text-[#DDA6FF]">
							{liveWpm}
						</span>
						<span class="text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase">
							WPM
						</span>
					</div>

					<!-- Live Accuracy -->
					<div class="flex items-baseline gap-1.5">
						<span
							class={cn(
								'font-mono text-xl font-black tabular-nums sm:text-2xl',
								liveAccuracyPct >= 95
									? 'text-[#46A302] dark:text-[#7BE328]'
									: liveAccuracyPct >= 85
										? 'text-[#E5A000] dark:text-[#FFD633]'
										: 'text-[#EA2B2B] dark:text-[#FF7C7C]'
							)}
						>
							{liveAccuracyPct}%
						</span>
						<span class="text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase">
							Acc
						</span>
					</div>

					<!-- Progress or Blitz Countdown -->
					{#if !isTrickyDrillActive && mode === 'blitz'}
						<div class="flex items-baseline gap-1.5">
							<span
								class={cn(
									'font-mono text-xl font-black tabular-nums sm:text-2xl',
									blitzRemainingSec <= 5 && runPhase === 'running'
										? 'animate-pulse text-[#FF4B4B]'
										: 'text-[#946200] dark:text-[#FFD633]'
								)}
							>
								{formatClock(runPhase === 'idle' ? blitzDuration : blitzRemainingSec)}
							</span>
							<span class="text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase">
								Left
							</span>
						</div>
					{:else}
						<div class="flex items-baseline gap-2">
							<span class="font-mono text-xl font-black text-foreground tabular-nums sm:text-2xl">
								{progressPct}%
							</span>
							<span class="font-mono text-xs font-bold text-muted-foreground tabular-nums">
								({typedText.length}/{targetText.length} · {formatClock(elapsedMs / 1000)})
							</span>
						</div>
					{/if}
				</div>

				<!-- Anti-Softlock Peek Helper (Levels 2 & 3) + Shortcut Hint + Restart -->
				<div class="flex flex-wrap items-center gap-2">
					{#if effectiveGhostLevel > 1}
						<button
							type="button"
							onpointerdown={startButtonPeek}
							onpointerup={stopButtonPeek}
							onpointerleave={stopButtonPeek}
							onpointercancel={stopButtonPeek}
							aria-pressed={isPeeking}
							class={cn(
								'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-[3px] px-3 text-xs font-extrabold tracking-wide uppercase select-none transition-all',
								isPeeking
									? 'translate-y-0.5 border-[#E5A000] border-b-2 bg-[#FFC800] text-[#5C3D00]'
									: 'border-[#E5B400]/60 bg-[#FFF5CC] text-[#946200] hover:brightness-97 dark:border-[#FFC800]/45 dark:bg-[#FFC800]/15 dark:text-[#FFD633]'
							)}
							title="Hold Alt key or press and hold this button to peek at hidden words"
						>
							<Eye class="size-3.5" strokeWidth={2.5} />
							<span>Hold [Alt] or 👁️ Peek</span>
							{#if peeksUsed > 0}
								<span class="rounded-md bg-black/10 px-1.5 py-0.2 font-mono text-[0.66rem] dark:bg-white/15">
									{peeksUsed}
								</span>
							{/if}
						</button>
					{/if}

					<span
						class={cn(
							'hidden items-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-[0.68rem] font-bold sm:inline-flex',
							tabArmed
								? 'border-[#8442C2] bg-[#F3E8FF] text-[#8930C9] dark:border-[#CE82FF] dark:bg-[#CE82FF]/25 dark:text-[#DDA6FF]'
								: 'border-slate-200 bg-white text-muted-foreground dark:border-[#2B434E] dark:bg-[#131F24]'
						)}
					>
						{#if tabArmed}
							Press [Enter ↵] to Restart
						{:else}
							[Esc] or [Tab+Enter] Restart
						{/if}
					</span>

					<button
						type="button"
						onclick={() => resetRun({ reshuffleBlitz: mode === 'blitz', focus: true })}
						class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-[3px] border-slate-200 bg-white px-3 text-xs font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:border-[#A560E8] hover:text-[#8930C9] active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200 dark:hover:border-[#CE82FF] dark:hover:text-[#DDA6FF]"
					>
						<RotateCcw class="size-3.5" strokeWidth={2.5} /> Restart
					</button>
				</div>
			</div>

			<!-- Citation & Provision Metadata Bar -->
			<div
				class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 sm:px-6 dark:border-[#2B434E]/80"
			>
				<div class="flex flex-wrap items-center gap-2">
					{#if isTrickyDrillActive}
						<span
							class="rounded-lg border border-[#EA2B2B]/35 bg-[#FFDFE0] px-2.5 py-0.5 font-mono text-[0.7rem] font-black text-[#EA2B2B] uppercase dark:border-[#FF4B4B]/40 dark:bg-[#FF4B4B]/18 dark:text-[#FF7C7C]"
						>
							TARGETED DRILL
						</span>
						<span class="text-xs font-extrabold text-foreground sm:text-sm">
							Missed Terms Muscle-Memory Sprint
						</span>
					{:else if mode === 'codal'}
						<span
							class="rounded-lg border border-[#A560E8]/35 bg-[#F3E8FF] px-2.5 py-0.5 font-mono text-[0.7rem] font-black text-[#8930C9] uppercase dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/18 dark:text-[#DDA6FF]"
						>
							{activeProvision.citation}
						</span>
						<span class="text-xs font-extrabold text-foreground sm:text-sm">
							{activeProvision.title}
						</span>
						<span class="hidden text-xs font-semibold text-muted-foreground md:inline">
							· {activeProvision.category}
						</span>
					{:else if mode === 'blitz'}
						<span
							class="rounded-lg border border-[#E5B400]/45 bg-[#FFF5CC] px-2.5 py-0.5 font-mono text-[0.7rem] font-black text-[#946200] uppercase dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
						>
							{blitzDuration}S SPELLING BLITZ
						</span>
						<span class="text-xs font-extrabold text-foreground sm:text-sm">
							Bar Exam Spelling Traps &amp; Latin Maxims
						</span>
					{:else}
						<span
							class="rounded-lg border border-[#1899D6]/35 bg-[#DDF4FF] px-2.5 py-0.5 font-mono text-[0.7rem] font-black text-[#1899D6] uppercase dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/18 dark:text-[#66D1FF]"
						>
							{activeCustomCitation}
						</span>
						<span class="text-xs font-extrabold text-foreground sm:text-sm">
							{activeCustomTitle}
						</span>
					{/if}
				</div>

				<div class="flex items-center gap-2">
					{#if effectiveGhostLevel > 1}
						<span
							class={cn(
								'rounded-full border px-2.5 py-0.5 text-[0.68rem] font-extrabold tracking-wide uppercase',
								effectiveGhostLevel === 2
									? 'border-[#A560E8]/40 bg-[#F3E8FF] text-[#8930C9] dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]'
									: 'border-[#E07D00]/40 bg-[#FFF4E5] text-[#C96B00] dark:border-[#FF9600]/40 dark:bg-[#FF9600]/20 dark:text-[#FFAD33]'
							)}
						>
							{ghostLevelLabel(effectiveGhostLevel)}
							{#if effectiveGhostLevel === 2}
								({activeClozeWords.length} key terms)
							{/if}
						</span>
					{/if}

					{#if runPhase === 'idle'}
						<span class="text-[0.72rem] font-bold text-muted-foreground">
							{isInputFocused ? 'Start typing to begin timer...' : 'Click or tap box to focus keyboard'}
						</span>
					{/if}
				</div>
			</div>

			<!-- Monkeytype Typing Surface (Click/Tap anywhere focuses anchored hidden input) -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				onclick={focusTypingInput}
				class={cn(
					'relative cursor-text px-5 py-7 transition-colors sm:px-8 sm:py-9',
					isInputFocused
						? 'bg-white dark:bg-[#131F24]'
						: 'bg-slate-50/50 dark:bg-[#131F24]/75'
				)}
			>
				<!-- Anchored Visually-Hidden Input for Desktop + Mobile Keyboards (Zero Scroll Glitch) -->
				<input
					bind:this={hiddenInputEl}
					type="text"
					inputmode="text"
					autocomplete="off"
					autocorrect="off"
					autocapitalize="off"
					spellcheck={false}
					aria-label="Type the legal provision text"
					oninput={handleInputEvent}
					onkeydown={handleInputKeydown}
					onfocus={() => {
						isInputFocused = true;
						updateCaretPosition();
					}}
					onblur={() => {
						isInputFocused = false;
					}}
					class="pointer-events-none absolute top-1/2 left-6 h-8 w-40 -translate-y-1/2 opacity-0"
				/>

				{#if !isInputFocused}
					<div class="mb-3 flex items-center justify-between">
						<span
							class="inline-flex items-center gap-1.5 rounded-full border border-[#A560E8]/45 bg-[#F3E8FF]/90 px-3 py-1 text-xs font-extrabold text-[#8930C9] dark:border-[#CE82FF]/45 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]"
						>
							<Keyboard class="size-3.5" strokeWidth={2.5} /> Tap or click here to activate keyboard
						</span>
					</div>
				{/if}

				<!-- Controlled Scroll Viewport (Prevents Page Jumping on Long Codals & Blitz Streams) -->
				<div
					bind:this={typingViewportEl}
					class="relative max-h-[16.5rem] overflow-y-auto pr-1 select-none sm:max-h-[18.5rem]"
				>
					<div
						bind:this={wordsContainerEl}
						style="font-family: 'JetBrains Mono', 'Fira Code', 'Cascadia Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;"
						class="relative flex flex-wrap items-baseline text-lg leading-[2.1] font-medium tracking-[0.01em] sm:text-[1.35rem] sm:leading-[2.15]"
					>
						<!-- Smooth Animated Monkeytype Caret -->
						<div
							aria-hidden="true"
							style={`transform: translate3d(${caretX}px, ${caretY}px, 0); height: ${caretH}px;`}
							class={cn(
								'pointer-events-none absolute top-0 left-0 z-10 w-[2.5px] rounded-full bg-[#A560E8] transition-[transform,height] duration-75 ease-out dark:bg-[#CE82FF]',
								!isInputFocused && 'opacity-40',
								isInputFocused && runPhase === 'idle' && 'animate-pulse'
							)}
						></div>

						{#each wordSegments as seg (seg.wordIndex)}
							<span class="inline-flex whitespace-pre">
								{#each seg.chars as c (c.index)}
									{@const isTyped = c.index < typedText.length}
									{@const typedCh = isTyped ? typedText[c.index] : ''}
									{@const isCorrect = isTyped && typedCh === c.expected}
									{@const isWrong = isTyped && typedCh !== c.expected}
									{@const wasGhostChar =
										(effectiveGhostLevel === 2 && c.maskedInL2) ||
										(effectiveGhostLevel === 3 && c.maskedInL3)}
									{@const isMaskedNow = !isPeeking && wasGhostChar}

									<span
										data-char-idx={c.index}
										class={cn(
											'inline-block rounded-[3px]',
											isCorrect &&
												(wasGhostChar
													? 'font-semibold text-[#3F8D02] dark:text-[#7BE328]'
													: 'text-[#1F2937] dark:text-[#F3F4F6]'),
											isWrong &&
												'bg-[#FF4B4B]/20 text-[#FF4B4B] underline decoration-[#FF4B4B] decoration-2 underline-offset-4',
											!isTyped &&
												(isMaskedNow
													? effectiveGhostLevel === 2
														? 'text-[#A560E8]/70 decoration-[#A560E8]/50 underline decoration-dotted underline-offset-4 dark:text-[#CE82FF]/65'
														: 'text-slate-400/75 dark:text-slate-500/75'
													: isPeeking && wasGhostChar
														? 'bg-[#FFF5CC] text-[#946200] dark:bg-[#FFC800]/22 dark:text-[#FFD633]'
														: 'text-slate-400 dark:text-slate-500')
										)}
									>{#if isCorrect}{c.expected}{:else if isWrong}{#if isMaskedNow}{typedCh === ' ' ? '_' : typedCh}{:else}{c.expected}{/if}{:else if isMaskedNow}_{:else}{c.expected}{/if}</span>
								{/each}

								{#if seg.spaceChar}
									{@const sc = seg.spaceChar}
									{@const spTyped = sc.index < typedText.length}
									{@const spCh = spTyped ? typedText[sc.index] : ''}
									{@const spWrong = spTyped && spCh !== ' '}
									<span
										data-char-idx={sc.index}
										class={cn(
											'inline-block rounded-[3px]',
											spWrong && 'bg-[#FF4B4B]/28 text-[#FF4B4B] underline decoration-[#FF4B4B] decoration-2'
										)}
									>{spWrong ? (spCh === ' ' ? ' ' : spCh) : ' '}</span>
								{/if}
							</span>
						{/each}
					</div>
				</div>
			</div>
		</section>
	{:else if lastRunSummary}
		<!-- =================================================================== -->
		<!-- POST-RUN RESULTS & MISTAKE REVIEW PANEL                             -->
		<!-- =================================================================== -->
		<section
			aria-label="Juris Type run results"
			class="animate-duo-bounce-in flex flex-col gap-5 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-5 sm:p-7 dark:border-[#2B434E]"
		>
			<!-- Top Banner: Big WPM + NEW BEST Badge -->
			<div class="flex flex-wrap items-center justify-between gap-4 border-b-2 border-slate-100 pb-5 dark:border-[#2B434E]">
				<div class="flex flex-col gap-1.5">
					<div class="flex flex-wrap items-center gap-2">
						<span
							class="rounded-full border-2 border-[#A560E8]/40 bg-[#F3E8FF] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#8930C9] uppercase dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]"
						>
							{lastRunSummary.modeLabel} Complete
						</span>

						{#if lastRunSummary.ghostLevel > 1}
							<span
								class="rounded-full border-2 border-[#E07D00]/45 bg-[#FFF4E5] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#C96B00] uppercase dark:border-[#FF9600]/40 dark:bg-[#FF9600]/20 dark:text-[#FFAD33]"
							>
								{ghostLevelLabel(lastRunSummary.ghostLevel)}
							</span>
						{:else if isGhostSupported}
							<span
								class="rounded-full border-2 border-[#46A302]/35 bg-[#D7FFB8] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#3F8D02] uppercase dark:border-[#58CC02]/40 dark:bg-[#58CC02]/15 dark:text-[#7BE328]"
							>
								Level 1: Copy
							</span>
						{/if}

						{#if lastRunSummary.isNewBestWpm}
							<span
								class="animate-duo-pop inline-flex items-center gap-1 rounded-full border-2 border-[#E5A000] bg-[#FFC800] px-3 py-0.5 font-mono text-xs font-black tracking-wider text-[#5C3D00] uppercase shadow-xs"
							>
								<Trophy class="size-3.5" strokeWidth={2.75} /> NEW BEST!
							</span>
						{/if}
					</div>

					<h2 class="font-brand text-2xl font-extrabold text-foreground sm:text-3xl">
						{lastRunSummary.citationLabel} — <span class="text-[#A560E8] dark:text-[#CE82FF]">{lastRunSummary.titleLabel}</span>
					</h2>
				</div>

				<!-- Hero WPM Display -->
				<div
					class="flex items-baseline gap-2 rounded-3xl border-2 border-b-4 border-[#8442C2] bg-[#F3E8FF] px-6 py-3 dark:border-[#CE82FF]/60 dark:bg-[#CE82FF]/18"
				>
					<span class="font-mono text-4xl font-black text-[#8930C9] tabular-nums sm:text-5xl dark:text-[#DDA6FF]">
						{lastRunSummary.wpm}
					</span>
					<span class="text-sm font-extrabold tracking-wider text-[#8930C9] uppercase dark:text-[#DDA6FF]">
						WPM
					</span>
				</div>
			</div>

			<!-- Telemetry Stat Tiles -->
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
				<div
					class="flex flex-col gap-1 rounded-2xl border-2 border-slate-200/90 bg-slate-50/75 p-3.5 dark:border-[#2B434E] dark:bg-[#131F24]/75"
				>
					<span class="text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
						Accuracy
					</span>
					<span
						class={cn(
							'font-mono text-2xl font-black tabular-nums',
							lastRunSummary.accuracyPct >= 95
								? 'text-[#46A302] dark:text-[#7BE328]'
								: lastRunSummary.accuracyPct >= 85
									? 'text-[#E5A000] dark:text-[#FFD633]'
									: 'text-[#EA2B2B] dark:text-[#FF7C7C]'
						)}
					>
						{lastRunSummary.accuracyPct}%
					</span>
					<span class="text-[0.7rem] font-bold text-muted-foreground tabular-nums">
						{lastRunSummary.correctKeystrokes}/{lastRunSummary.totalKeystrokes} keystrokes
					</span>
				</div>

				<div
					class="flex flex-col gap-1 rounded-2xl border-2 border-slate-200/90 bg-slate-50/75 p-3.5 dark:border-[#2B434E] dark:bg-[#131F24]/75"
				>
					<span class="text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
						Time Taken
					</span>
					<span class="font-mono text-2xl font-black text-foreground tabular-nums">
						{lastRunSummary.elapsedSec.toFixed(1)}s
					</span>
					<span class="text-[0.7rem] font-bold text-muted-foreground tabular-nums">
						{lastRunSummary.wordsTyped} standard words
					</span>
				</div>

				<div
					class="flex flex-col gap-1 rounded-2xl border-2 border-slate-200/90 bg-slate-50/75 p-3.5 dark:border-[#2B434E] dark:bg-[#131F24]/75"
				>
					<span class="text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
						{lastRunSummary.ghostLevel > 1 ? 'Ghost Mode & Peeks' : 'Recall Level'}
					</span>
					<span class="font-mono text-lg font-black text-[#8930C9] uppercase dark:text-[#DDA6FF]">
						{lastRunSummary.ghostLevel === 1
							? 'Copy (Lv.1)'
							: lastRunSummary.ghostLevel === 2
								? 'Cloze (Lv.2)'
								: '1st-Letter (Lv.3)'}
					</span>
					<span class="text-[0.7rem] font-bold text-muted-foreground">
						{#if lastRunSummary.ghostLevel > 1}
							{lastRunSummary.peeksUsed} {lastRunSummary.peeksUsed === 1 ? 'peek' : 'peeks'} used
						{:else}
							Try Level 2 Cloze next!
						{/if}
					</span>
				</div>

				<div
					class="flex flex-col gap-1 rounded-2xl border-2 border-[#E5B400]/45 bg-[#FFF5CC]/65 p-3.5 dark:border-[#FFC800]/35 dark:bg-[#FFC800]/12"
				>
					<span class="text-[0.68rem] font-extrabold tracking-wider text-[#946200] uppercase dark:text-[#FFD633]">
						All-Time Best
					</span>
					<span class="font-mono text-2xl font-black text-[#946200] tabular-nums dark:text-[#FFD633]">
						{typeStats.bestWpm} WPM
					</span>
					<span class="text-[0.7rem] font-bold text-[#946200]/85 tabular-nums dark:text-[#FFD633]/85">
						{typeStats.bestAccuracy}% best acc · {typeStats.totalWordsTyped}w typed
					</span>
				</div>
			</div>

			<!-- Tricky Words Breakdown -->
			<div
				class="flex flex-col gap-2.5 rounded-2xl border-2 border-slate-200/90 bg-slate-50/70 p-4 dark:border-[#2B434E] dark:bg-[#131F24]/70"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-xs font-extrabold tracking-wider text-foreground uppercase">
						Tricky Words Breakdown
					</span>
					{#if lastRunSummary.trickyWords.length > 0}
						<span class="font-mono text-[0.72rem] font-bold text-[#EA2B2B] dark:text-[#FF7C7C]">
							{lastRunSummary.trickyWords.length} {lastRunSummary.trickyWords.length === 1 ? 'term' : 'terms'} with typos
						</span>
					{/if}
				</div>

				{#if lastRunSummary.trickyWords.length === 0}
					<div
						class="inline-flex items-center gap-2 rounded-xl border-2 border-[#46A302]/40 bg-[#D7FFB8]/65 px-3.5 py-2 text-xs font-extrabold text-[#3F8D02] dark:border-[#58CC02]/40 dark:bg-[#58CC02]/15 dark:text-[#7BE328]"
					>
						<CheckCircle2 class="size-4 shrink-0" strokeWidth={2.75} />
						<span>Flawless run! Zero typos across every character.</span>
					</div>
				{:else}
					<div class="flex flex-wrap items-center gap-2">
						{#each lastRunSummary.trickyWords as word (word)}
							<span
								class="inline-flex items-center gap-1 rounded-xl border-2 border-[#EA2B2B]/35 bg-[#FFDFE0]/80 px-3 py-1 font-mono text-xs font-bold text-[#EA2B2B] dark:border-[#FF4B4B]/40 dark:bg-[#FF4B4B]/18 dark:text-[#FF7C7C]"
							>
								<AlertCircle class="size-3 shrink-0" strokeWidth={2.5} />
								{word}
							</span>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Verbatim Codal Recap (Codal Sprint & Custom Sandbox) -->
			{#if mode !== 'blitz' && !isTrickyDrillActive}
				<div
					class="flex flex-col gap-1.5 rounded-2xl border-2 border-[#A560E8]/25 bg-[#F3E8FF]/35 p-4 dark:border-[#CE82FF]/25 dark:bg-[#CE82FF]/8"
				>
					<span class="flex items-center gap-1.5 text-[0.68rem] font-extrabold tracking-wider text-[#8930C9] uppercase dark:text-[#DDA6FF]">
						<BookOpen class="size-3.5" strokeWidth={2.5} /> Verbatim Text Drilled ({lastRunSummary.citationLabel})
					</span>
					<p class="font-mono text-xs leading-relaxed text-foreground sm:text-sm">
						{lastRunSummary.completedText}
					</p>
				</div>
			{/if}

			<!-- Tactile Action Buttons -->
			<div class="flex flex-wrap items-center justify-between gap-3 pt-1">
				<div class="flex flex-wrap items-center gap-2.5">
					<button
						type="button"
						onclick={() => resetRun({ reshuffleBlitz: false, focus: true })}
						class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 border-slate-300 bg-white px-5 text-xs font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:bg-slate-50 active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
					>
						<RotateCcw class="size-4" strokeWidth={2.75} /> Retry Same
					</button>

					{#if lastRunSummary.trickyWords.length > 0}
						<button
							type="button"
							onclick={() => launchTrickyWordsDrill(lastRunSummary?.trickyWords ?? [])}
							class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 border-[#EA2B2B] bg-[#FF4B4B] px-5 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:brightness-96 active:translate-y-0.5 active:border-b-2"
						>
							<Target class="size-4" strokeWidth={2.75} />
							Practice Tricky Words ({lastRunSummary.trickyWords.length})
						</button>
					{/if}
				</div>

				<button
					type="button"
					onclick={handleNextAfterResults}
					class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 border-[#8442C2] bg-[#A560E8] px-6 text-xs font-extrabold tracking-wide text-white uppercase transition-all hover:brightness-96 active:translate-y-0.5 active:border-b-2"
				>
					<span>
						{#if isTrickyDrillActive}
							Back to {mode === 'codal' ? 'Codal Sprint' : mode === 'blitz' ? 'Spelling Blitz' : 'Custom Sandbox'}
						{:else if mode === 'blitz'}
							Next Blitz Stream
						{:else}
							Next Provision
						{/if}
					</span>
					<ArrowRight class="size-4" strokeWidth={3} />
				</button>
			</div>
		</section>
	{/if}
</div>
