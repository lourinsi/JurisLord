import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MIN_EXTRACTED_CHARS = 100;
export const MAX_EXTRACTED_CHARS = 25_000;

export const SCANNED_PDF_ERROR =
	'No readable text found. If this is a scanned PDF, upload a text-based PDF or DOCX.';

export interface ExtractedFileResult {
	text: string;
	originalLength: number;
	truncated: boolean;
	fileName: string;
	suggestedTitle: string;
}

/** Derives a clean, human-readable deck title from an uploaded filename. */
export function titleFromFilename(fileName: string): string {
	const base = fileName
		.replace(/\.(pdf|docx|txt|md)$/i, '')
		.replace(/[_-]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return base || 'Custom Law Reviewer';
}

/**
 * Truncates text to at most `maxChars`, cutting at the cleanest paragraph or sentence boundary
 * near the limit so prompts never end mid-word or mid-clause.
 */
export function truncateOnParagraphBoundary(raw: string, maxChars = MAX_EXTRACTED_CHARS): {
	text: string;
	truncated: boolean;
} {
	const normalized = raw
		.replace(/\r\n?/g, '\n')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

	if (normalized.length <= maxChars) {
		return { text: normalized, truncated: false };
	}

	const slice = normalized.slice(0, maxChars);
	const minCut = Math.floor(maxChars * 0.8);

	// 1. Prefer double-newline paragraph break
	const paraIdx = slice.lastIndexOf('\n\n');
	if (paraIdx >= minCut) {
		return { text: slice.slice(0, paraIdx).trim(), truncated: true };
	}

	// 2. Next prefer single newline break
	const lineIdx = slice.lastIndexOf('\n');
	if (lineIdx >= minCut) {
		return { text: slice.slice(0, lineIdx).trim(), truncated: true };
	}

	// 3. Next prefer sentence end
	const sentenceMatch = Math.max(
		slice.lastIndexOf('. '),
		slice.lastIndexOf('? '),
		slice.lastIndexOf('! ')
	);
	if (sentenceMatch >= minCut) {
		return { text: slice.slice(0, sentenceMatch + 1).trim(), truncated: true };
	}

	// 4. Fall back to last whitespace boundary
	const spaceIdx = slice.lastIndexOf(' ');
	if (spaceIdx >= minCut) {
		return { text: slice.slice(0, spaceIdx).trim(), truncated: true };
	}

	return { text: slice.trim(), truncated: true };
}

async function extractPdfText(file: File): Promise<string> {
	const pdfjs = await import('pdfjs-dist');
	if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
		pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
	}

	const arrayBuffer = await file.arrayBuffer();
	const loadingTask = pdfjs.getDocument({
		data: new Uint8Array(arrayBuffer),
		useSystemFonts: true
	});
	const pdf = await loadingTask.promise;

	const pages: string[] = [];
	let collectedChars = 0;

	for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
		const page = await pdf.getPage(pageNum);
		const content = await page.getTextContent();
		const parts: string[] = [];
		for (const item of content.items) {
			if ('str' in item && typeof item.str === 'string') {
				parts.push(item.str);
				parts.push((item as { hasEOL?: boolean }).hasEOL ? '\n' : ' ');
			}
		}
		const pageText = parts
			.join('')
			.replace(/[ \t]+/g, ' ')
			.replace(/ *\n */g, '\n')
			.trim();
		if (pageText) {
			pages.push(pageText);
			collectedChars += pageText.length;
		}
		// Stop early once we have comfortably exceeded the 25,000-char cap
		if (collectedChars >= MAX_EXTRACTED_CHARS + 5000) {
			break;
		}
	}

	return pages.join('\n\n');
}

async function extractDocxText(file: File): Promise<string> {
	const mammothMod = await import('mammoth');
	const mammoth = mammothMod.default ?? mammothMod;
	const arrayBuffer = await file.arrayBuffer();
	const result = await mammoth.extractRawText({ arrayBuffer });
	return result.value ?? '';
}

/**
 * Extracts and validates text from a `.pdf`, `.docx`, `.txt`, or `.md` reviewer file in the browser,
 * returning both the capped text (max 25,000 chars on paragraph boundaries) and metadata.
 */
export async function extractReviewerFile(file: File): Promise<ExtractedFileResult> {
	if (!file) {
		throw new Error('Please choose a file to upload.');
	}
	if (file.size > MAX_FILE_BYTES) {
		throw new Error('File exceeds the 15MB limit. Please upload a smaller PDF, DOCX, TXT, or MD file.');
	}

	const lower = file.name.toLowerCase();
	let rawText = '';

	if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
		rawText = await extractPdfText(file);
	} else if (
		lower.endsWith('.docx') ||
		file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
	) {
		rawText = await extractDocxText(file);
	} else if (
		lower.endsWith('.txt') ||
		lower.endsWith('.md') ||
		file.type === 'text/plain' ||
		file.type === 'text/markdown'
	) {
		rawText = await file.text();
	} else {
		throw new Error('Unsupported file format. Please upload a .pdf, .docx, .txt, or .md file.');
	}

	const cleaned = rawText
		.replace(/\u0000/g, '')
		.replace(/\r\n?/g, '\n')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

	if (cleaned.length < MIN_EXTRACTED_CHARS) {
		throw new Error(SCANNED_PDF_ERROR);
	}

	const { text, truncated } = truncateOnParagraphBoundary(cleaned, MAX_EXTRACTED_CHARS);

	return {
		text,
		originalLength: cleaned.length,
		truncated,
		fileName: file.name,
		suggestedTitle: titleFromFilename(file.name)
	};
}

/**
 * Browser-only helper that extracts text from `.pdf`, `.docx`, `.txt`, or `.md`,
 * validates size (<= 15MB) and minimum readable length (>= 100 chars),
 * and caps output at 25,000 characters on clean paragraph boundaries.
 */
export async function extractFileText(file: File): Promise<string> {
	const res = await extractReviewerFile(file);
	return res.text;
}
