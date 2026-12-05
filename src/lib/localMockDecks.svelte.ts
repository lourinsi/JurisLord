import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { LawModule, McqQuestion, McqTag, ModuleTopic, Subject, UserMcqAttempt } from '$lib/types';
import { userStorage } from '$lib/stores/storage.svelte';

export type MockQuestionCount = 10 | 20 | 30;
export type MockQuestionFormat = 'mixed' | 'mcq' | 'tf';
export type MockExamStyle = 'balanced' | 'situational' | 'codal';

export interface CustomDeckProgress {
	answers: Record<string, UserMcqAttempt>;
	bookmarkedIds: string[];
	bestScore: number | null;
	lastAttemptAt?: number;
}

export interface CustomMockDeck {
	id: string;
	title: string;
	fileName: string;
	createdAt: number;
	updatedAt: number;
	questionCount: MockQuestionCount;
	format: MockQuestionFormat;
	examStyle: MockExamStyle;
	questions: McqQuestion[];
	sourceText: string;
	progress: CustomDeckProgress;
}

export interface DailyAiQuota {
	date: string;
	count: number;
	limit: number;
	remaining: number;
	limitReached: boolean;
}

export const DAILY_AI_LIMIT = 3;
const IDB_DECKS_KEY = 'juris_lord_custom_decks_v1';
const LS_DECKS_FALLBACK_KEY = 'juris_lord_custom_decks_fallback_v1';
const LS_QUOTA_KEY = 'juris_lord_daily_ai_quota_v1';

const VALID_TAGS: readonly McqTag[] = [
	'memorization',
	'requisites',
	'exceptions',
	'effects',
	'jurisprudence'
];

/** Returns the local calendar date formatted as `YYYY-MM-DD`. */
export function getLocalCalendarDate(): string {
	const d = new Date();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

function slugifyTopic(s: string): string {
	return (
		s
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_+|_+$/g, '')
			.slice(0, 40) || 'general'
	);
}

function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function buildSourceStudyGuideHtml(title: string, fileName: string, sourceText: string): string {
	const safeTitle = escapeHtml(title);
	const safeFile = escapeHtml(fileName || 'Uploaded Reviewer');
	if (!sourceText || !sourceText.trim()) {
		return `<h2 class="sg-h2" id="uploaded-reviewer-notes">${safeTitle} — Uploaded Deck</h2>
<p>This custom mock exam deck was imported from <strong>${safeFile}</strong>. Open the <strong>MCQs</strong> tab to practice or run a timed exam.</p>`;
	}
	const paragraphs = sourceText
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean)
		.slice(0, 120);
	const bodyHtml = paragraphs
		.map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
		.join('\n');
	return `<h2 class="sg-h2" id="uploaded-reviewer-notes">Uploaded Reviewer Notes (${safeFile})</h2>
<div class="sg-example"><span class="exoex-label">Extracted Source Material</span>Extracted locally in your browser from <strong>${safeFile}</strong> (${sourceText.length.toLocaleString()} characters).</div>
${bodyHtml}`;
}

/** Converts a saved `CustomMockDeck` into a `Subject` compatible with `McqQuizEngine`, `SubjectNav`, and `/module/[slug]`. */
export function customDeckToSubject(deck: CustomMockDeck): Subject {
	const topicMap = new Map<string, { name: string; count: number }>();
	for (const q of deck.questions) {
		const tid = q.topicId || 'general';
		const cur = topicMap.get(tid);
		if (cur) cur.count++;
		else topicMap.set(tid, { name: q.topic || deck.title, count: 1 });
	}
	const topics: ModuleTopic[] = [...topicMap.entries()].map(([id, info]) => ({
		id,
		name: info.name,
		eyebrow: 'CUSTOM DECK TOPIC',
		desc: `${info.count} generated question${info.count === 1 ? '' : 's'}`
	}));

	const formatLabel =
		deck.format === 'tf'
			? 'True or False'
			: deck.format === 'mcq'
				? 'Multiple Choice'
				: 'Mixed MCQ & True/False';
	const styleLabel =
		deck.examStyle === 'situational'
			? 'Bar Situational'
			: deck.examStyle === 'codal'
				? 'Codal & Memorization'
				: 'Balanced Law School Exam';

	const mod: LawModule = {
		id: deck.id,
		title: deck.title,
		subjectCategory: 'Custom Mocks',
		eyebrow: `Custom Upload · ${deck.fileName}`,
		description: `Custom ${formatLabel} mock exam (${deck.questions.length} questions, ${styleLabel}) generated from ${deck.fileName}.`,
		legalScope: `${deck.fileName} · ${deck.questions.length} Questions · ${styleLabel}`,
		topics,
		studyGuideIntro: `Extracted notes and ${deck.questions.length} custom mock exam questions from ${deck.fileName}.`,
		studyGuideHtml: buildSourceStudyGuideHtml(deck.title, deck.fileName, deck.sourceText),
		mcqs: deck.questions,
		essays: [],
		cases: []
	};

	return {
		...mod,
		sources: [mod],
		legacyIds: [deck.id]
	};
}

/** Hydrates `userStorage` attempts and bookmarks from a custom deck's saved progress. */
function hydrateUserStorageFromDeck(deck: CustomMockDeck) {
	if (typeof window === 'undefined') return;
	for (const [qid, att] of Object.entries(deck.progress?.answers ?? {})) {
		if (!userStorage.mcqAttempts[qid] || att.timestamp > userStorage.mcqAttempts[qid].timestamp) {
			userStorage.mcqAttempts[qid] = {
				questionId: qid,
				selectedIndex: att.selectedIndex,
				isCorrect: att.isCorrect,
				timestamp: att.timestamp
			};
		}
	}
	for (const bmId of deck.progress?.bookmarkedIds ?? []) {
		if (!userStorage.bookmarks.includes(bmId)) {
			userStorage.bookmarks = [...userStorage.bookmarks, bmId];
		}
	}
}

class CustomDecksStore {
	decks = $state<CustomMockDeck[]>([]);
	loaded = $state(false);
	quotaCount = $state(0);
	quotaDate = $state(getLocalCalendarDate());

	constructor() {
		if (typeof window !== 'undefined') {
			this.refreshDailyQuota();
			this.loadSyncFallback();
			void this.init();
		}
	}

	private loadSyncFallback(): void {
		try {
			const raw = localStorage.getItem(LS_DECKS_FALLBACK_KEY);
			if (raw) {
				const parsed = JSON.parse(raw);
				if (Array.isArray(parsed) && parsed.length > 0) {
					const sorted = [...parsed].sort((a, b) => b.createdAt - a.createdAt);
					this.decks = sorted;
					for (const d of sorted) hydrateUserStorageFromDeck(d);
				}
			}
		} catch {
			// ignore sync fallback error
		}
	}

	async init(): Promise<CustomMockDeck[]> {
		if (typeof window === 'undefined') return [];
		this.refreshDailyQuota();
		try {
			const stored = await idbGet<CustomMockDeck[]>(IDB_DECKS_KEY);
			if (Array.isArray(stored)) {
				const sorted = [...stored].sort((a, b) => b.createdAt - a.createdAt);
				this.decks = sorted;
				for (const d of sorted) hydrateUserStorageFromDeck(d);
				this.loaded = true;
				return sorted;
			}
		} catch (err) {
			console.warn('IndexedDB unavailable, reading custom decks from localStorage fallback', err);
		}

		try {
			const raw = localStorage.getItem(LS_DECKS_FALLBACK_KEY);
			if (raw) {
				const parsed = JSON.parse(raw);
				if (Array.isArray(parsed)) {
					const sorted = [...parsed].sort((a, b) => b.createdAt - a.createdAt);
					this.decks = sorted;
					for (const d of sorted) hydrateUserStorageFromDeck(d);
				}
			}
		} catch {
			// ignore fallback read error
		}
		this.loaded = true;
		return this.decks;
	}

	async persist(nextDecks: CustomMockDeck[]): Promise<void> {
		const sorted = [...nextDecks].sort((a, b) => b.createdAt - a.createdAt);
		this.decks = sorted;
		if (typeof window === 'undefined') return;
		try {
			await idbSet(IDB_DECKS_KEY, $state.snapshot(sorted));
		} catch (err) {
			console.warn('IndexedDB write failed, falling back to localStorage', err);
		}
		try {
			// Also mirror a lightweight copy in localStorage so synchronous cold loads work immediately
			const compact = sorted.map((d) => ({
				...d,
				sourceText: d.sourceText.slice(0, 25_000)
			}));
			localStorage.setItem(LS_DECKS_FALLBACK_KEY, JSON.stringify(compact));
		} catch {
			// ignore localStorage quota limits if any
		}
	}

	refreshDailyQuota(): DailyAiQuota {
		const today = getLocalCalendarDate();
		let count = 0;
		if (typeof window !== 'undefined') {
			try {
				const raw = localStorage.getItem(LS_QUOTA_KEY);
				if (raw) {
					const parsed = JSON.parse(raw) as { date?: string; count?: number };
					if (parsed && parsed.date === today && typeof parsed.count === 'number') {
						count = Math.max(0, Math.floor(parsed.count));
					} else {
						localStorage.setItem(LS_QUOTA_KEY, JSON.stringify({ date: today, count: 0 }));
					}
				}
			} catch {
				count = 0;
			}
		}
		this.quotaDate = today;
		this.quotaCount = count;
		const remaining = Math.max(0, DAILY_AI_LIMIT - count);
		return {
			date: today,
			count,
			limit: DAILY_AI_LIMIT,
			remaining,
			limitReached: count >= DAILY_AI_LIMIT
		};
	}

	incrementDailyQuota(): DailyAiQuota {
		const cur = this.refreshDailyQuota();
		const nextCount = cur.count + 1;
		this.quotaCount = nextCount;
		if (typeof window !== 'undefined') {
			try {
				localStorage.setItem(LS_QUOTA_KEY, JSON.stringify({ date: cur.date, count: nextCount }));
			} catch {
				// ignore quota write errors
			}
		}
		const remaining = Math.max(0, DAILY_AI_LIMIT - nextCount);
		return {
			date: cur.date,
			count: nextCount,
			limit: DAILY_AI_LIMIT,
			remaining,
			limitReached: nextCount >= DAILY_AI_LIMIT
		};
	}
}

export const customDecksStore = new CustomDecksStore();

/** Returns current 3/day AI generation quota status for today. */
export function getDailyAiQuota(): DailyAiQuota {
	return customDecksStore.refreshDailyQuota();
}

/** Increments today's AI generation counter in localStorage. */
export function incrementDailyAiQuota(): DailyAiQuota {
	return customDecksStore.incrementDailyQuota();
}

/** Saves a new or updated custom deck to IndexedDB and updates reactive state. */
export async function saveCustomDeck(deck: CustomMockDeck): Promise<CustomMockDeck> {
	if (!customDecksStore.loaded) {
		await customDecksStore.init();
	}
	const existingIdx = customDecksStore.decks.findIndex((d) => d.id === deck.id);
	const next = [...customDecksStore.decks];
	if (existingIdx >= 0) {
		next[existingIdx] = deck;
	} else {
		next.unshift(deck);
	}
	hydrateUserStorageFromDeck(deck);
	await customDecksStore.persist(next);
	return deck;
}

/** Retrieves all saved local custom decks sorted by `createdAt` descending. */
export async function getAllCustomDecks(): Promise<CustomMockDeck[]> {
	if (!customDecksStore.loaded) {
		return await customDecksStore.init();
	}
	return [...customDecksStore.decks].sort((a, b) => b.createdAt - a.createdAt);
}

/** Updates a custom deck's `answers`, `bookmarkedIds`, and `bestScore` in IndexedDB. */
export async function updateCustomDeckProgress(
	deckId: string,
	progress: Partial<CustomDeckProgress>
): Promise<CustomMockDeck | undefined> {
	if (!customDecksStore.loaded) {
		await customDecksStore.init();
	}
	const idx = customDecksStore.decks.findIndex((d) => d.id === deckId);
	if (idx < 0) return undefined;
	const target = customDecksStore.decks[idx];
	const nextBest =
		progress.bestScore !== undefined && progress.bestScore !== null
			? Math.max(target.progress.bestScore ?? 0, progress.bestScore)
			: target.progress.bestScore;
	const updated: CustomMockDeck = {
		...target,
		updatedAt: Date.now(),
		progress: {
			answers: progress.answers ?? target.progress.answers,
			bookmarkedIds: progress.bookmarkedIds ?? target.progress.bookmarkedIds,
			bestScore: nextBest,
			lastAttemptAt: Date.now()
		}
	};
	const next = [...customDecksStore.decks];
	next[idx] = updated;
	await customDecksStore.persist(next);
	return updated;
}

/** Syncs a custom deck's IndexedDB progress from `userStorage` after answering or submitting an exam. */
export async function syncCustomDeckFromUserStorage(
	deckId: string,
	examScorePct?: number
): Promise<void> {
	const prefix = `${deckId}:`;
	const answers: Record<string, UserMcqAttempt> = {};
	for (const [k, v] of Object.entries(userStorage.mcqAttempts)) {
		if (k.startsWith(prefix)) answers[k] = v;
	}
	const bookmarkedIds = userStorage.bookmarks.filter((id) => id.startsWith(prefix));
	await updateCustomDeckProgress(deckId, {
		answers,
		bookmarkedIds,
		...(typeof examScorePct === 'number' ? { bestScore: examScorePct } : {})
	});
}

/** Deletes a custom deck from IndexedDB and clears its saved attempts/bookmarks. */
export async function deleteCustomDeck(deckId: string): Promise<void> {
	if (!customDecksStore.loaded) {
		await customDecksStore.init();
	}
	const prefix = `${deckId}:`;
	for (const k of Object.keys(userStorage.mcqAttempts)) {
		if (k.startsWith(prefix)) delete userStorage.mcqAttempts[k];
	}
	userStorage.bookmarks = userStorage.bookmarks.filter((id) => !id.startsWith(prefix));
	const next = customDecksStore.decks.filter((d) => d.id !== deckId);
	await customDecksStore.persist(next);
}

/** Downloads a custom deck as a `.json` file to share with blockmates or back up locally. */
export function exportDeckAsJson(deck: CustomMockDeck): void {
	if (typeof window === 'undefined') return;
	const payload = {
		app: 'juris-lord-custom-deck',
		version: 1,
		exportedAt: new Date().toISOString(),
		deck: $state.snapshot(deck)
	};
	const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const safeSlug =
		deck.title
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'custom-mock-exam';
	const a = document.createElement('a');
	a.href = url;
	a.download = `${safeSlug}-juris-lord.json`;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}

/** Validates and normalizes an array of raw question objects into `McqQuestion[]`. */
export function normalizeGeneratedQuestions(
	rawInput: unknown,
	deckId: string,
	defaultTopic = 'Uploaded Reviewer'
): McqQuestion[] {
	let arr: unknown[] = [];

	if (typeof rawInput === 'string') {
		const cleaned = rawInput
			.trim()
			.replace(/^```(?:json)?\s*/i, '')
			.replace(/\s*```$/i, '')
			.trim();
		let parsed: unknown;
		try {
			parsed = JSON.parse(cleaned);
		} catch {
			// Try extracting the outermost JSON array or object from a pasted response
			const firstBracket = cleaned.indexOf('[');
			const lastBracket = cleaned.lastIndexOf(']');
			if (firstBracket !== -1 && lastBracket > firstBracket) {
				parsed = JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
			} else {
				throw new Error('Could not parse JSON. Make sure you pasted the complete JSON output.');
			}
		}
		return normalizeGeneratedQuestions(parsed, deckId, defaultTopic);
	}

	if (Array.isArray(rawInput)) {
		arr = rawInput;
	} else if (rawInput && typeof rawInput === 'object') {
		const obj = rawInput as Record<string, unknown>;
		if (Array.isArray(obj.questions)) arr = obj.questions;
		else if (obj.deck && typeof obj.deck === 'object' && Array.isArray((obj.deck as Record<string, unknown>).questions)) {
			arr = (obj.deck as Record<string, unknown>).questions as unknown[];
		}
	}

	if (!arr.length) {
		throw new Error('No valid questions found in the JSON data.');
	}

	const out: McqQuestion[] = [];

	for (let i = 0; i < arr.length; i++) {
		const item = arr[i];
		if (!item || typeof item !== 'object') continue;
		const r = item as Record<string, unknown>;

		const question = typeof r.question === 'string' ? r.question.trim() : '';
		if (!question) continue;

		const rawOpts = Array.isArray(r.options) ? r.options : [];
		const options = rawOpts
			.map((o) => (typeof o === 'string' ? o.trim() : String(o ?? '').trim()))
			.filter(Boolean);
		if (options.length < 2) continue;

		let correctIndex =
			typeof r.correctIndex === 'number' && Number.isInteger(r.correctIndex)
				? r.correctIndex
				: 0;
		if (correctIndex < 0 || correctIndex >= options.length) {
			correctIndex = 0;
		}

		const topic =
			typeof r.topic === 'string' && r.topic.trim() ? r.topic.trim() : defaultTopic;
		const topicId = slugifyTopic(topic);
		const rawTag = typeof r.tag === 'string' ? (r.tag.trim().toLowerCase() as McqTag) : undefined;
		const tag: McqTag =
			rawTag && VALID_TAGS.includes(rawTag) ? rawTag : 'jurisprudence';

		const legalBasis =
			typeof r.legalBasis === 'string' && r.legalBasis.trim()
				? r.legalBasis.trim()
				: 'Uploaded Reviewer Material';
		const explanation =
			typeof r.explanation === 'string' && r.explanation.trim()
				? r.explanation.trim()
				: `The correct answer is "${options[correctIndex]}".`;
		const hint =
			typeof r.hint === 'string' && r.hint.trim() ? r.hint.trim() : undefined;

		let optionExplanations: string[] | undefined;
		if (Array.isArray(r.optionExplanations) && r.optionExplanations.length === options.length) {
			optionExplanations = r.optionExplanations.map((x) =>
				typeof x === 'string' ? x.trim() : ''
			);
		}

		out.push({
			id: `${deckId}:${topicId}:${out.length + 1}`,
			topic,
			topicId,
			tag,
			question,
			options,
			...(optionExplanations ? { optionExplanations } : {}),
			correctIndex,
			explanation,
			legalBasis,
			...(hint ? { hint } : {})
		});
	}

	if (!out.length) {
		throw new Error(
			'No valid questions matched the required schema (question, options[], correctIndex, explanation, legalBasis).'
		);
	}

	return out;
}

/** Imports a `.json` deck file exported from Juris Lord or generated via JSON schema. */
export async function importDeckFromJson(file: File): Promise<CustomMockDeck> {
	const rawText = await file.text();
	let parsed: unknown;
	try {
		parsed = JSON.parse(rawText);
	} catch {
		throw new Error('Invalid JSON file. Please select a valid .json mock exam deck.');
	}

	const now = Date.now();
	const newDeckId = `custom_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

	if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
		const obj = parsed as Record<string, unknown>;
		const candidate = (obj.deck && typeof obj.deck === 'object' ? obj.deck : obj) as Record<
			string,
			unknown
		>;

		const title =
			typeof candidate.title === 'string' && candidate.title.trim()
				? candidate.title.trim()
				: file.name.replace(/\.json$/i, '').replace(/[-_]+/g, ' ');
		const fileName =
			typeof candidate.fileName === 'string' && candidate.fileName.trim()
				? candidate.fileName.trim()
				: file.name;
		const sourceText =
			typeof candidate.sourceText === 'string' ? candidate.sourceText : '';
		const questions = normalizeGeneratedQuestions(
			candidate.questions ?? parsed,
			newDeckId,
			title
		);

		const deck: CustomMockDeck = {
			id: newDeckId,
			title,
			fileName,
			createdAt: now,
			updatedAt: now,
			questionCount: (questions.length >= 25 ? 30 : questions.length >= 15 ? 20 : 10) as MockQuestionCount,
			format:
				candidate.format === 'mcq' || candidate.format === 'tf' || candidate.format === 'mixed'
					? candidate.format
					: 'mixed',
			examStyle:
				candidate.examStyle === 'situational' ||
				candidate.examStyle === 'codal' ||
				candidate.examStyle === 'balanced'
					? candidate.examStyle
					: 'balanced',
			questions,
			sourceText,
			progress: {
				answers: {},
				bookmarkedIds: [],
				bestScore: null
			}
		};

		return await saveCustomDeck(deck);
	}

	const title = file.name.replace(/\.json$/i, '').replace(/[-_]+/g, ' ') || 'Imported Mock Deck';
	const questions = normalizeGeneratedQuestions(parsed, newDeckId, title);
	const deck: CustomMockDeck = {
		id: newDeckId,
		title,
		fileName: file.name,
		createdAt: now,
		updatedAt: now,
		questionCount: (questions.length >= 25 ? 30 : questions.length >= 15 ? 20 : 10) as MockQuestionCount,
		format: 'mixed',
		examStyle: 'balanced',
		questions,
		sourceText: '',
		progress: {
			answers: {},
			bookmarkedIds: [],
			bestScore: null
		}
	};
	return await saveCustomDeck(deck);
}

/** Builds the ready-to-copy prompt for the Zero-Token "Use Your Own ChatGPT / Gemini" fallback. */
export function buildZeroTokenPrompt(opts: {
	title: string;
	sourceText: string;
	questionCount: MockQuestionCount;
	format: MockQuestionFormat;
	examStyle: MockExamStyle;
}): string {
	const formatInstruction =
		opts.format === 'tf'
			? 'Generate ONLY True or False questions where `options` is strictly `["True", "False"]`.'
			: opts.format === 'mcq'
				? 'Generate ONLY 4-option Multiple Choice questions (`options` array of 4 concise choices).'
				: 'Generate a balanced mix of 4-option Multiple Choice questions (~70%) and 2-option True or False questions (`["True", "False"]`, ~30%).';

	const styleInstruction =
		opts.examStyle === 'situational'
			? 'Focus heavily on short Bar-exam situational fact patterns testing exceptions to general rules, doctrinal twists, and controlling Supreme Court jurisprudence.'
			: opts.examStyle === 'codal'
				? 'Focus on codal provisions, mandatory requisites/elements, periods, voting thresholds, and statutory distinctions.'
				: 'Balance short situational bar problems, exceptions to general rules, concurring requisites, and landmark jurisprudential doctrines.';

	return `You are a seasoned Philippine Law Professor and Bar Examiner creating a ${opts.questionCount}-item mock exam for "${opts.title}".

INSTRUCTIONS:
1. Ground every question STRICTLY in the uploaded reviewer material below.
2. ${formatInstruction}
3. ${styleInstruction}
4. Keep answer choices concise and mutually exclusive.
5. Return ONLY a raw valid JSON object (no markdown fences, no commentary before or after) matching this exact schema:

{
  "questions": [
    {
      "topic": "Short sub-topic name from the reviewer",
      "tag": "exceptions" | "requisites" | "jurisprudence" | "effects" | "memorization",
      "question": "Full question stem",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "legalBasis": "Specific Article, Section, Rule, Statute, or Case cited in the reviewer",
      "explanation": "Crisp 1-2 sentence explanation stating why the correct option prevails under the legal basis.",
      "optionExplanations": [
        "1-line reason for Option A",
        "1-line reason for Option B",
        "1-line reason for Option C",
        "1-line reason for Option D"
      ],
      "hint": "Short optional hint without giving away the answer"
    }
  ]
}

=== UPLOADED REVIEWER TEXT (${opts.title}) ===
${opts.sourceText}`;
}
