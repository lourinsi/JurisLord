import {
	ACTIVE_SEMESTER,
	type EffectiveSemesterResult,
	type SemesterId
} from '$lib/config/semesters';
import { getEffectiveBuiltInSubjects, loadSubject } from '$lib/data/modules';
import { loadKitForSubject } from '$lib/kit-registry.svelte';
import type { CustomMockDeck } from '$lib/localMockDecks';
import { resolveCorrectIndex } from '$lib/mcq';
import { userStorage } from '$lib/stores/storage.svelte';
import { isComboMcq, isTrueFalseMcq, mcqMatchesTopic } from '$lib/topics';
import type { McqTag, Subject } from '$lib/types';
import {
	baseMcqPoolingWeight,
	buildSubjectExamBank,
	formatWeightMultiplier,
	type FilterOption,
	type SubjectExamBank,
	type UnifiedMcqItem
} from '$lib/unified-exam';
import {
	buildRandomizedWave,
	getEffectiveArcadeTerms,
	getTermsForPack,
	shuffleArray,
	type ArcadeCategory,
	type ArcadePack,
	type ArcadeTerm
} from '$lib/data/arcadeTerms';

export type ArcadeDeckSource = 'terms' | 'mcqs' | 'mix';
export type ArcadeLikelihoodFilter = 'all' | 'likely' | 'less_likely' | 'missed';
export type ArcadeFormatFilter = 'all' | 'tf_only';

export interface ArcadeTermCard extends ArcadeTerm {
	source: 'term';
}

export interface ArcadeMcqCard {
	source: 'mcq';
	id: string;
	subjectId: string;
	subjectTitle: string;
	category: ArcadeCategory;
	topicId: string;
	topicName: string;
	topic: string;
	question: string;
	options: string[];
	optionExplanations?: string[];
	correctIndex: number;
	explanation: string;
	legalBasis?: string;
	hint?: string;
	tag?: McqTag;
	isFinals?: boolean;
	baseWeight: number;
	isTrueFalse: boolean;
	isCombo: boolean;
	comboStatements: string[];
	hasLetterRef: boolean;
	hasPositionalSummary: boolean;
}

export type ArcadeCard = ArcadeTermCard | ArcadeMcqCard;

export interface ArcadeWaveObstacle {
	id: string;
	label: string;
	isTarget: boolean;
	card: ArcadeCard;
	optionIndex?: number;
}

export const DEFAULT_SHORT_QUESTION_MAX_CHARS = 150;

export interface ArcadeSubjectOption {
	subjectId: string;
	label: string;
	shortLabel: string;
	totalCount: number;
}

export interface ArcadeTopicFilterOption {
	key: string; // `${subjectId}::${topicId}`
	subjectId: string;
	topicId: string;
	label: string;
	count: number;
	isMockOrFinals: boolean;
	group: 'exam' | 'topic' | 'style';
}

export interface ArcadeFilterConfig {
	pack: ArcadePack;
	source: ArcadeDeckSource;
	subjectFilter: string; // 'all' | 'consti1' | 'crim1' | 'crim1_lloren' | 'pfr' | 'crimpro' | 'statcon' | 'philo'
	topicFilter: string; // 'all' | 'mock_finals' | `${subjectId}::${topicId}`
	formatFilter: ArcadeFormatFilter;
	likelihoodFilter: ArcadeLikelihoodFilter;
	maxQuestionChars: number | null;
}

export interface CardLikelihoodInfo {
	baseWeight: number;
	userWeight: number;
	effectiveWeight: number;
	probabilityPct: number;
	multiplierText: string;
	badgeLabel: string;
	tier: 'high' | 'normal' | 'low';
}

const SUBJECT_TO_CATEGORY: Record<string, ArcadeCategory> = {
	consti1: 'Constitutional Law',
	crim1: 'Criminal Law',
	crim1_lloren: 'Criminal Law',
	pfr: 'Civil Law (PFR & ObliCon)',
	crimpro: 'Criminal Procedure',
	statcon: 'StatCon & Legal Maxims',
	philo: 'StatCon & Legal Maxims'
};

const SUBJECT_SHORT_NAMES: Record<string, string> = {
	consti1: 'Consti Law',
	crim1: 'Crim Law',
	crim1_lloren: 'Crim Law (Lloren)',
	pfr: 'Civil Law (PFR)',
	crimpro: 'CrimPro',
	statcon: 'StatCon',
	philo: 'Legal Philo'
};

export const SUBJECT_MAIN_LABELS: Record<string, string> = {
	consti1: 'Constitutional Law',
	crim1: 'Criminal Law 1',
	crim1_lloren: 'Criminal Law 1 (Lloren)',
	pfr: 'Civil Law (PFR)',
	crimpro: 'Criminal Procedure',
	statcon: 'Statutory Construction',
	philo: 'Legal Philosophy'
};

const CATEGORY_TO_SUBJECTS: Record<ArcadeCategory, string[]> = {
	'Constitutional Law': ['consti1'],
	'Criminal Law': ['crim1'],
	'Civil Law (PFR & ObliCon)': ['pfr'],
	'Criminal Procedure': ['crimpro'],
	'StatCon & Legal Maxims': ['statcon', 'philo']
};

/**
 * Resolves built-in subjects for Juris Run using `getEffectiveSemesterContent`,
 * prioritizing `ACTIVE_SEMESTER` ('2nd-sem') and automatically falling back to '1st-sem' while empty.
 */
export function getEffectiveArcadeMcqSemester(
	preferred: SemesterId = ACTIVE_SEMESTER
): EffectiveSemesterResult<Subject> {
	return getEffectiveBuiltInSubjects(preferred);
}

function categoryForSubject(subj: Subject): ArcadeCategory {
	if (SUBJECT_TO_CATEGORY[subj.id]) return SUBJECT_TO_CATEGORY[subj.id];
	switch (subj.subjectCategory) {
		case 'Political Law':
			return 'Constitutional Law';
		case 'Criminal Law':
			return 'Criminal Law';
		case 'Civil Law':
		case 'Civil Law — Supplement':
			return 'Civil Law (PFR & ObliCon)';
		case 'Remedial Law':
			return 'Criminal Procedure';
		default:
			return 'StatCon & Legal Maxims';
	}
}

export function getSubjectsForPack(
	pack: ArcadePack,
	includeLloren: boolean,
	preferred: SemesterId = ACTIVE_SEMESTER
): string[] {
	const effective = getEffectiveArcadeMcqSemester(preferred);
	const available = effective.items.filter((m) => includeLloren || m.id !== 'crim1_lloren');

	if (pack === 'All (Chaos Mix)') {
		const orderedPreferred = ['consti1', 'crim1', ...(includeLloren ? ['crim1_lloren'] : []), 'pfr', 'crimpro', 'statcon', 'philo'];
		const availIds = new Set(available.map((m) => m.id));
		const result = orderedPreferred.filter((id) => availIds.has(id));
		for (const m of available) {
			if (!result.includes(m.id)) result.push(m.id);
		}
		return result;
	}

	const mapped = CATEGORY_TO_SUBJECTS[pack] ?? [];
	const availIds = new Set(available.map((m) => m.id));
	const list: string[] = [];
	for (const id of mapped) {
		if (availIds.has(id)) list.push(id);
		if (id === 'crim1' && includeLloren && availIds.has('crim1_lloren')) {
			list.push('crim1_lloren');
		}
	}
	for (const m of available) {
		if (!list.includes(m.id) && categoryForSubject(m) === pack) {
			list.push(m.id);
		}
	}
	return list;
}

interface SubjectPoolCacheEntry {
	subjectId: string;
	subject: Subject;
	bank: SubjectExamBank;
	cards: ArcadeMcqCard[];
}

const subjectPoolCache = new Map<string, Promise<SubjectPoolCacheEntry | null>>();

function stripLeadingOptionLetter(text: string): string {
	return text.replace(/^\s*(?:\([a-hA-H]\)|[a-hA-H][.)])\s+/, '').trim();
}

function isSummaryPositionalOption(opt: string): boolean {
	return /\b(all of the above|none of the above|both of the above|neither of the above)\b/i.test(opt);
}

function hasLetterReferenceOption(options: string[]): boolean {
	return options.some(
		(opt, idx) =>
			idx >= 2 &&
			/\b(both\s*\(?[a-c]\)?\s*(and|&)\s*\(?[a-c]\)?|neither\s*\(?[a-c]\)?\s*nor\s*\(?[a-c]\)?|only\s*\(?[a-c]\)?|\(?[a-c]\)?\s*(?:and|,)\s*\(?[a-c]\)?\s*(?:are|both)?\s*(?:true|false|correct|wrong)?)\b/i.test(
				opt
			)
	);
}

function isMockOrFinalsFilter(opt: FilterOption): boolean {
	return (
		opt.isFinals === true ||
		opt.id === 'mock_exam' ||
		opt.id === 'finals_exam' ||
		opt.id.startsWith('finals') ||
		/\bmock\b|\bfinals\b/i.test(opt.label)
	);
}

export function isMockOrFinalsMcq(card: Pick<ArcadeMcqCard, 'id' | 'topicId' | 'topicName' | 'isFinals'>): boolean {
	return (
		card.isFinals === true ||
		card.topicId === 'mock_exam' ||
		card.topicId === 'finals_exam' ||
		card.topicId === 'finals_all' ||
		card.topicId.startsWith('finals') ||
		/\bmock\b|\bfinals\b/i.test(card.topicName) ||
		/:finals:/i.test(card.id)
	);
}

function normalizeMcqToCard(item: UnifiedMcqItem, subject: Subject): ArcadeMcqCard | null {
	const cleanOptions = (item.options ?? []).map((o) => String(o ?? '').trim()).filter((o) => o.length > 0);
	if (cleanOptions.length < 2) return null;

	const rawCorrect = resolveCorrectIndex({
		options: item.options,
		correctIndex: item.correctIndex,
		key: item.key
	});
	const safeCorrectIndex = Math.max(0, Math.min(cleanOptions.length - 1, rawCorrect));
	const category = SUBJECT_TO_CATEGORY[subject.id] ?? 'Constitutional Law';

	const comboDetected =
		isComboMcq(item) ||
		(cleanOptions.length >= 6 &&
			cleanOptions.slice(3).some((opt) => /\b(a\s+and\s+b|a,\s*b,\s*and\s*c|are\s+true|none\s+of\s+the\s+above)\b/i.test(opt)));

	const comboStatements = comboDetected
		? cleanOptions.slice(0, 3).map((opt, idx) => `(${String.fromCharCode(97 + idx)}) ${stripLeadingOptionLetter(opt)}`)
		: [];

	const trueFalse = isTrueFalseMcq(item) || cleanOptions.length === 2;
	const letterRef = !comboDetected && hasLetterReferenceOption(cleanOptions);
	const positionalSummary = cleanOptions.some(isSummaryPositionalOption);

	return {
		source: 'mcq',
		id: item.id,
		subjectId: subject.id,
		subjectTitle: SUBJECT_SHORT_NAMES[subject.id] ?? subject.title,
		category,
		topicId: item.topicId,
		topicName: item.topicName,
		topic: item.topicName,
		question: item.question.trim(),
		options: cleanOptions,
		optionExplanations: item.optionExplanations,
		correctIndex: safeCorrectIndex,
		explanation: item.explanation?.trim() ?? '',
		legalBasis: item.legalBasis?.trim(),
		hint: item.hint?.trim(),
		tag: item.tag,
		isFinals: item.isFinals,
		baseWeight: baseMcqPoolingWeight({ topicId: item.topicId, tag: item.tag }),
		isTrueFalse: trueFalse,
		isCombo: comboDetected,
		comboStatements,
		hasLetterRef: letterRef,
		hasPositionalSummary: positionalSummary
	};
}

async function loadSingleSubjectPool(subjectId: string): Promise<SubjectPoolCacheEntry | null> {
	const existing = subjectPoolCache.get(subjectId);
	if (existing) return existing;

	const promise = (async () => {
		try {
			const [subject, kit] = await Promise.all([
				loadSubject(subjectId, 'practice'),
				loadKitForSubject(subjectId).catch(() => undefined)
			]);
			if (!subject) return null;
			const bank = buildSubjectExamBank({ subject, kit });
			const cards: ArcadeMcqCard[] = [];
			const seen = new Set<string>();
			for (const mcq of bank.mcqs) {
				if (seen.has(mcq.id)) continue;
				seen.add(mcq.id);
				const card = normalizeMcqToCard(mcq, subject);
				if (card) cards.push(card);
			}
			return { subjectId, subject, bank, cards };
		} catch (err) {
			console.warn('[arcadeMcqs] Failed loading subject pool:', subjectId, err);
			subjectPoolCache.delete(subjectId);
			return null;
		}
	})();

	subjectPoolCache.set(subjectId, promise);
	return promise;
}

export async function loadArcadeMcqsForPack(
	pack: ArcadePack,
	includeLloren: boolean
): Promise<{
	cards: ArcadeMcqCard[];
	subjectOptions: ArcadeSubjectOption[];
	topicFilters: ArcadeTopicFilterOption[];
}> {
	const subjectIds = getSubjectsForPack(pack, includeLloren);
	const results = await Promise.all(subjectIds.map((id) => loadSingleSubjectPool(id)));

	const cards: ArcadeMcqCard[] = [];
	const subjectOptions: ArcadeSubjectOption[] = [];
	const topicFilters: ArcadeTopicFilterOption[] = [];

	for (const entry of results) {
		if (!entry) continue;
		cards.push(...entry.cards);

		subjectOptions.push({
			subjectId: entry.subjectId,
			label: SUBJECT_MAIN_LABELS[entry.subjectId] ?? entry.subject.title,
			shortLabel: SUBJECT_SHORT_NAMES[entry.subjectId] ?? entry.subject.title,
			totalCount: entry.cards.length
		});

		const subjectTopics = entry.bank.mcqTopics.filter((t) => t.id !== 'all' && t.count > 0);
		for (const topic of subjectTopics) {
			const isExam = isMockOrFinalsFilter(topic) || /^quiz\d*$/i.test(topic.id);
			const isStyle = topic.id.startsWith('type:') || topic.id.startsWith('tag:');
			topicFilters.push({
				key: `${entry.subjectId}::${topic.id}`,
				subjectId: entry.subjectId,
				topicId: topic.id,
				label: topic.label,
				count: topic.count,
				isMockOrFinals: isMockOrFinalsFilter(topic),
				group: isExam ? 'exam' : isStyle ? 'style' : 'topic'
			});
		}
	}

	// Order within each subject: Exams/Mocks -> Syllabus Topics -> Study Styles/Tags
	const groupRank: Record<ArcadeTopicFilterOption['group'], number> = { exam: 0, topic: 1, style: 2 };
	topicFilters.sort((a, b) => groupRank[a.group] - groupRank[b.group]);

	return { cards, subjectOptions, topicFilters };
}

/**
 * Converts a locally saved IndexedDB `CustomMockDeck` into `ArcadeMcqCard[]`
 * so Juris Clash (and future arcade games) can battle with custom uploaded mock exams.
 */
export function customDeckToArcadeCards(
	deck: CustomMockDeck,
	category: ArcadeCategory = 'Constitutional Law'
): ArcadeMcqCard[] {
	const out: ArcadeMcqCard[] = [];
	const seen = new Set<string>();

	for (const q of deck.questions) {
		if (!q || seen.has(q.id)) continue;
		const cleanOptions = (q.options ?? []).map((o) => String(o ?? '').trim()).filter(Boolean);
		if (cleanOptions.length < 2) continue;
		seen.add(q.id);

		const safeCorrectIndex = Math.max(
			0,
			Math.min(
				cleanOptions.length - 1,
				resolveCorrectIndex({
					options: q.options,
					correctIndex: q.correctIndex,
					key: q.key
				})
			)
		);

		const comboDetected =
			cleanOptions.length >= 6 &&
			cleanOptions
				.slice(3)
				.some((opt) =>
					/\b(a\s+and\s+b|a,\s*b,\s*and\s*c|are\s+true|none\s+of\s+the\s+above)\b/i.test(opt)
				);

		const comboStatements = comboDetected
			? cleanOptions
					.slice(0, 3)
					.map((opt, idx) => `(${String.fromCharCode(97 + idx)}) ${stripLeadingOptionLetter(opt)}`)
			: [];

		const trueFalse =
			cleanOptions.length === 2 ||
			(cleanOptions.length === 2 &&
				cleanOptions.every((o) => /^(true|false|yes|no)$/i.test(o)));
		const letterRef = !comboDetected && hasLetterReferenceOption(cleanOptions);
		const positionalSummary = cleanOptions.some(isSummaryPositionalOption);

		out.push({
			source: 'mcq',
			id: q.id,
			subjectId: deck.id,
			subjectTitle: deck.title,
			category,
			topicId: q.topicId || 'custom',
			topicName: q.topic || deck.title,
			topic: q.topic || deck.title,
			question: q.question.trim(),
			options: cleanOptions,
			optionExplanations: q.optionExplanations,
			correctIndex: safeCorrectIndex,
			explanation: q.explanation?.trim() ?? '',
			legalBasis: q.legalBasis?.trim(),
			hint: q.hint?.trim(),
			tag: q.tag,
			baseWeight: 1,
			isTrueFalse: trueFalse,
			isCombo: comboDetected,
			comboStatements,
			hasLetterRef: letterRef,
			hasPositionalSummary: positionalSummary
		});
	}

	return out;
}

export function getTermCardsForPack(
	pack: ArcadePack,
	preferred: SemesterId = ACTIVE_SEMESTER
): ArcadeTermCard[] {
	const sourceTerms =
		pack === 'All (Chaos Mix)'
			? getEffectiveArcadeTerms(preferred).items
			: getTermsForPack(pack, preferred);
	return sourceTerms.map((t) => ({ ...t, source: 'term' as const }));
}

export function getMcqEffectiveWeight(card: ArcadeMcqCard): {
	baseWeight: number;
	userWeight: number;
	effectiveWeight: number;
} {
	const baseWeight = card.baseWeight;
	const userWeight = userStorage.getExamWeight(card.id);
	const effectiveWeight = Math.max(0.05, Number((baseWeight * userWeight).toFixed(4)));
	return { baseWeight, userWeight, effectiveWeight };
}

export function getCardEffectiveWeight(card: ArcadeCard): number {
	if (card.source === 'term') return 1;
	return getMcqEffectiveWeight(card).effectiveWeight;
}

export function filterArcadeMcqs(
	mcqs: ArcadeMcqCard[],
	config: Pick<
		ArcadeFilterConfig,
		'subjectFilter' | 'topicFilter' | 'formatFilter' | 'likelihoodFilter' | 'maxQuestionChars'
	>
): ArcadeMcqCard[] {
	return mcqs.filter((card) => {
		// 1. Main Subject filter
		if (config.subjectFilter && config.subjectFilter !== 'all') {
			if (card.subjectId !== config.subjectFilter) return false;
		}

		// 2. Short question length cap filter (max characters in question stem)
		if (config.maxQuestionChars !== null && config.maxQuestionChars > 0) {
			if (card.question.length > config.maxQuestionChars) return false;
		}

		// 3. Topic / Exam filter
		if (config.topicFilter === 'mock_finals') {
			if (!isMockOrFinalsMcq(card)) return false;
		} else if (config.topicFilter !== 'all') {
			const sepIdx = config.topicFilter.indexOf('::');
			if (sepIdx !== -1) {
				const subjectId = config.topicFilter.slice(0, sepIdx);
				const topicId = config.topicFilter.slice(sepIdx + 2);
				if (card.subjectId !== subjectId) return false;
				if (!mcqMatchesTopic(card, topicId)) return false;
			}
		}

		// 4. Question format filter
		if (config.formatFilter === 'tf_only' && !card.isTrueFalse) {
			return false;
		}

		// 5. Mock-exam Likelihood / Attempt filter
		if (config.likelihoodFilter !== 'all') {
			const { userWeight, effectiveWeight } = getMcqEffectiveWeight(card);
			if (config.likelihoodFilter === 'likely' && effectiveWeight <= 1.05) {
				return false;
			}
			if (config.likelihoodFilter === 'less_likely' && effectiveWeight >= 0.95) {
				return false;
			}
			if (config.likelihoodFilter === 'missed') {
				const attempt = userStorage.mcqAttempts[card.id];
				const isMissed = userWeight > 1.05 || (attempt !== undefined && !attempt.isCorrect);
				if (!isMissed) return false;
			}
		}

		return true;
	});
}

export function countMatchingTopicItems(
	scopedMcqs: ArcadeMcqCard[],
	topicKey: string
): number {
	if (topicKey === 'all') return scopedMcqs.length;
	if (topicKey === 'mock_finals') {
		let c = 0;
		for (const m of scopedMcqs) if (isMockOrFinalsMcq(m)) c++;
		return c;
	}
	const sepIdx = topicKey.indexOf('::');
	if (sepIdx === -1) return 0;
	const subjectId = topicKey.slice(0, sepIdx);
	const topicId = topicKey.slice(sepIdx + 2);
	let count = 0;
	for (const m of scopedMcqs) {
		if (m.subjectId === subjectId && mcqMatchesTopic(m, topicId)) count++;
	}
	return count;
}

export function buildArcadeDeckPool(
	config: ArcadeFilterConfig,
	loadedMcqs: ArcadeMcqCard[]
): ArcadeCard[] {
	if (config.source === 'terms') {
		const rawTerms = getTermCardsForPack(config.pack);
		if (config.subjectFilter && config.subjectFilter !== 'all') {
			const cat = SUBJECT_TO_CATEGORY[config.subjectFilter];
			if (cat) return rawTerms.filter((t) => t.category === cat);
		}
		return rawTerms;
	}
	const filteredMcqs = filterArcadeMcqs(loadedMcqs, config);
	if (config.source === 'mcqs') {
		return filteredMcqs;
	}
	let terms = getTermCardsForPack(config.pack);
	if (config.subjectFilter && config.subjectFilter !== 'all') {
		const cat = SUBJECT_TO_CATEGORY[config.subjectFilter];
		if (cat) terms = terms.filter((t) => t.category === cat);
	}
	return [...terms, ...filteredMcqs];
}

/**
 * Efraimidis-Spirakis weighted sampling without replacement when `useWeightedOdds` is true,
 * or uniform Fisher-Yates shuffle otherwise. Never opens with `avoidId` when alternatives exist.
 */
export function buildWeightedArcadeDeck(
	pool: ArcadeCard[],
	useWeightedOdds: boolean,
	avoidId?: string | null
): ArcadeCard[] {
	if (pool.length === 0) return [];
	if (pool.length === 1) return [...pool];

	let ordered: ArcadeCard[];
	if (!useWeightedOdds) {
		ordered = shuffleArray([...pool]);
	} else {
		const scored = pool.map((card) => {
			const w = Math.max(0.05, getCardEffectiveWeight(card));
			const u = Math.max(1e-7, Math.random());
			return { card, score: Math.pow(u, 1 / w) };
		});
		scored.sort((a, b) => b.score - a.score);
		ordered = scored.map((entry) => entry.card);
	}

	if (avoidId && ordered[0].id === avoidId) {
		const swapIdx = ordered.findIndex((c, idx) => idx > 0 && c.id !== avoidId);
		if (swapIdx > 0) {
			[ordered[0], ordered[swapIdx]] = [ordered[swapIdx], ordered[0]];
		}
	}
	return ordered;
}

export function computeCardLikelihood(
	card: ArcadeCard,
	pool: ArcadeCard[],
	useWeightedOdds: boolean
): CardLikelihoodInfo | null {
	if (card.source !== 'mcq' || pool.length === 0) return null;

	const { baseWeight, userWeight, effectiveWeight } = getMcqEffectiveWeight(card);
	let probabilityPct: number;
	if (!useWeightedOdds) {
		probabilityPct = (1 / pool.length) * 100;
	} else {
		let totalWeight = 0;
		for (const item of pool) {
			totalWeight += getCardEffectiveWeight(item);
		}
		probabilityPct = totalWeight > 0 ? (effectiveWeight / totalWeight) * 100 : (1 / pool.length) * 100;
	}

	const mult = formatWeightMultiplier(effectiveWeight);
	const tier: CardLikelihoodInfo['tier'] =
		effectiveWeight >= 1.2 ? 'high' : effectiveWeight <= 0.85 ? 'low' : 'normal';
	const pctFormatted = probabilityPct >= 10 ? probabilityPct.toFixed(0) : probabilityPct >= 1 ? probabilityPct.toFixed(1) : probabilityPct.toFixed(2);

	const badgeLabel =
		tier === 'high'
			? `${mult} LIKELY · ${pctFormatted}% ODDS`
			: tier === 'low'
				? `${mult} LESS LIKELY · ${pctFormatted}% ODDS`
				: `${pctFormatted}% ODDS`;

	return {
		baseWeight,
		userWeight,
		effectiveWeight,
		probabilityPct,
		multiplierText: mult,
		badgeLabel,
		tier
	};
}

/**
 * Generates the incoming obstacles for the active card:
 * - ArcadeTerms: delegates to `buildRandomizedWave` (1-3 same-category traps + 1 right answer).
 * - 2-option True/False or Yes/No MCQs: strictly those 2 shuffled options.
 * - Combo (A-G) MCQs: target + 2 or 3 distinct other choices with `(a)/(b)/(c)` letter clarity.
 * - Positional/Letter-Ref 3-4 option MCQs: all options included cleanly.
 * - Standard 3-4 option MCQs: target + 1-3 randomly selected wrong options, Fisher-Yates shuffled.
 */
export function buildCardWave(card: ArcadeCard): ArcadeWaveObstacle[] {
	if (card.source === 'term') {
		return buildRandomizedWave(card).map((item, idx) => ({
			id: `wave-${card.id}-${idx}`,
			label: item.term.term,
			isTarget: item.isTarget,
			card: { ...item.term, source: 'term' as const }
		}));
	}

	const opts = card.options;
	const targetIdx = card.correctIndex;

	// Case 1: Strict 2-option question (True/False, Yes/No, binary)
	if (opts.length === 2) {
		const indices = shuffleArray([0, 1]);
		return indices.map((optIdx, pos) => ({
			id: `wave-${card.id}-${optIdx}-${pos}`,
			label: opts[optIdx],
			isTarget: optIdx === targetIdx,
			card,
			optionIndex: optIdx
		}));
	}

	// Format helper for options referencing letters `(a)`, `(b)`, `(c)`
	const formatOptLabel = (optIdx: number): string => {
		const raw = opts[optIdx];
		if ((card.isCombo || card.hasLetterRef) && optIdx < 3 && !isSummaryPositionalOption(raw)) {
			const letter = String.fromCharCode(97 + optIdx);
			const cleaned = stripLeadingOptionLetter(raw);
			return `(${letter}) ${cleaned}`;
		}
		return raw;
	};

	// Case 2: 3-4 choice MCQ with positional summary ('All of the above' / 'None of the above')
	// or explicit '(a) and (b)' references -> include all choices so wording stays coherent.
	if (opts.length <= 4 && (card.hasPositionalSummary || card.hasLetterRef)) {
		const allIndices = shuffleArray(opts.map((_, idx) => idx));
		return allIndices.map((optIdx, pos) => ({
			id: `wave-${card.id}-${optIdx}-${pos}`,
			label: formatOptLabel(optIdx),
			isTarget: optIdx === targetIdx,
			card,
			optionIndex: optIdx
		}));
	}

	// Case 3: Combo A-G (5+ options) or standard 3-4 choice MCQ
	const wrongIndices = opts.map((_, idx) => idx).filter((idx) => idx !== targetIdx);
	let chosenWrong: number[] = [];

	if (card.isCombo) {
		// Prefer concise combo/summary choices (`idx >= 3`) when sampling traps so floor plates stay crisp,
		// while always allowing single statements if needed.
		const comboWrong = shuffleArray(wrongIndices.filter((idx) => idx >= 3));
		const stmtWrong = shuffleArray(wrongIndices.filter((idx) => idx < 3));
		const desiredTraps = Math.random() < 0.5 ? 2 : 3;
		const pool = [...comboWrong, ...stmtWrong];
		chosenWrong = pool.slice(0, Math.min(desiredTraps, pool.length));
	} else {
		const roll = Math.random();
		const maxTraps = Math.min(3, wrongIndices.length);
		let trapCount = roll < 0.25 ? 1 : roll < 0.7 ? 2 : 3;
		trapCount = Math.max(1, Math.min(maxTraps, trapCount));
		chosenWrong = shuffleArray([...wrongIndices]).slice(0, trapCount);
	}

	const combined = shuffleArray([targetIdx, ...chosenWrong]);
	const seenLabels = new Set<string>();
	const wave: ArcadeWaveObstacle[] = [];
	for (let pos = 0; pos < combined.length; pos++) {
		const optIdx = combined[pos];
		const label = formatOptLabel(optIdx);
		const norm = label.toLowerCase();
		if (seenLabels.has(norm) && optIdx !== targetIdx) continue;
		seenLabels.add(norm);
		wave.push({
			id: `wave-${card.id}-${optIdx}-${pos}`,
			label,
			isTarget: optIdx === targetIdx,
			card,
			optionIndex: optIdx
		});
	}
	return wave;
}
