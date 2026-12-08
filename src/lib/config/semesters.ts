/**
 * Centralized Semester Scoping configuration for Juris Lord.
 *
 * Adding a future semester (e.g. '3rd-sem' or 'summer') only requires appending
 * its metadata to `SEMESTERS` in chronological order and updating `ACTIVE_SEMESTER`.
 * Existing subject IDs, question IDs, localStorage keys, and IndexedDB custom decks
 * are never altered.
 */

export type SemesterId = '1st-sem' | '2nd-sem';

export interface SemesterMeta {
	id: SemesterId;
	label: string;
	shortLabel: string;
	queryParam: string;
	order: number;
}

/** Ordered chronologically from earliest to latest. */
export const SEMESTERS: readonly SemesterMeta[] = [
	{
		id: '1st-sem',
		label: '1st Semester',
		shortLabel: '1st Sem',
		queryParam: '1st',
		order: 1
	},
	{
		id: '2nd-sem',
		label: '2nd Semester',
		shortLabel: '2nd Sem',
		queryParam: '2nd',
		order: 2
	}
] as const;

export const SEMESTER_META: Readonly<Record<SemesterId, SemesterMeta>> = {
	'1st-sem': SEMESTERS[0],
	'2nd-sem': SEMESTERS[1]
};

/** The currently active priority semester across the entire app. */
export const ACTIVE_SEMESTER: SemesterId = '2nd-sem';

/** Default semester tag applied to legacy/untagged built-in content. */
export const DEFAULT_LEGACY_SEMESTER: SemesterId = '1st-sem';

export function getSemesterMeta(id: SemesterId): SemesterMeta {
	return SEMESTER_META[id];
}

/** Parses a URL query param (`?sem=1st`, `?sem=1st-sem`, `?sem=2nd`, etc.) into a `SemesterId`. */
export function parseSemesterParam(raw: string | null | undefined): SemesterId | null {
	if (!raw) return null;
	const norm = raw.trim().toLowerCase();
	for (const s of SEMESTERS) {
		if (norm === s.id || norm === s.queryParam) return s.id;
	}
	return null;
}

/** Returns true when `semester` is an earlier (archived) semester relative to `ACTIVE_SEMESTER`. */
export function isArchivedSemester(semester: SemesterId | undefined): boolean {
	if (!semester) return false;
	return semester !== ACTIVE_SEMESTER;
}

/** Previous semesters ordered newest-archive first (e.g. `['1st-sem']`). */
export function getArchivedSemesters(): SemesterMeta[] {
	const activeOrder = SEMESTER_META[ACTIVE_SEMESTER].order;
	return SEMESTERS.filter((s) => s.order < activeOrder).sort((a, b) => b.order - a.order);
}

export interface EffectiveSemesterResult<T> {
	/** The semester whose items were selected. */
	semester: SemesterId;
	/** The semester that was prioritized first (defaults to `ACTIVE_SEMESTER`). */
	requestedSemester: SemesterId;
	/** True when `requestedSemester` had no items and the helper fell back to the latest populated semester. */
	isFallback: boolean;
	/** Items belonging to the resolved `semester`. */
	items: T[];
}

/**
 * Reusable content-resolution helper:
 * 1. Checks if `preferred` (default `ACTIVE_SEMESTER`, i.e. `'2nd-sem'`) has items.
 * 2. If populated, returns those items with `isFallback: false`.
 * 3. If empty, walks `SEMESTERS` in reverse chronological order and automatically falls back
 *    to the latest semester that has items (`isFallback: true`).
 */
export function getEffectiveSemesterContent<T>(
	items: readonly T[],
	getSemester: (item: T) => SemesterId | undefined,
	preferred: SemesterId = ACTIVE_SEMESTER
): EffectiveSemesterResult<T> {
	const preferredItems = items.filter((item) => (getSemester(item) ?? DEFAULT_LEGACY_SEMESTER) === preferred);
	if (preferredItems.length > 0) {
		return {
			semester: preferred,
			requestedSemester: preferred,
			isFallback: false,
			items: preferredItems
		};
	}

	const fallbackOrder = [...SEMESTERS]
		.filter((s) => s.id !== preferred)
		.sort((a, b) => b.order - a.order);

	for (const candidate of fallbackOrder) {
		const candidateItems = items.filter(
			(item) => (getSemester(item) ?? DEFAULT_LEGACY_SEMESTER) === candidate.id
		);
		if (candidateItems.length > 0) {
			return {
				semester: candidate.id,
				requestedSemester: preferred,
				isFallback: true,
				items: candidateItems
			};
		}
	}

	return {
		semester: preferred,
		requestedSemester: preferred,
		isFallback: false,
		items: []
	};
}
