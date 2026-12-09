import { json, type RequestHandler } from '@sveltejs/kit';

function getGeminiApiKey(): string {
	const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
	return proc?.env?.GEMINI_API_KEY?.trim() ?? '';
}

const SERVER_IP_DAILY_LIMIT = 4;
const ipQuotaMap = new Map<string, { date: string; count: number }>();

const COOLDOWN_PAYLOAD = {
	error: 'COOLDOWN',
	message:
		'Our free AI generator is currently on cooldown due to high traffic. Try again later, or use the free Copy-Prompt & Paste-JSON mode below!'
};

function todayKey(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function resolveClientIp(request: Request, fallbackGetter: () => string): string {
	const xff = request.headers.get('x-forwarded-for');
	if (xff) return xff.split(',')[0].trim();
	const realIp = request.headers.get('x-real-ip');
	if (realIp) return realIp.trim();
	try {
		return fallbackGetter() || 'local';
	} catch {
		return 'local';
	}
}

const RESPONSE_SCHEMA = {
	type: 'OBJECT',
	properties: {
		questions: {
			type: 'ARRAY',
			items: {
				type: 'OBJECT',
				properties: {
					topic: { type: 'STRING' },
					tag: {
						type: 'STRING',
						enum: ['memorization', 'requisites', 'exceptions', 'effects', 'jurisprudence']
					},
					question: { type: 'STRING' },
					options: {
						type: 'ARRAY',
						items: { type: 'STRING' }
					},
					correctIndex: { type: 'INTEGER' },
					legalBasis: { type: 'STRING' },
					explanation: { type: 'STRING' },
					optionExplanations: {
						type: 'ARRAY',
						items: { type: 'STRING' }
					},
					hint: { type: 'STRING' }
				},
				required: [
					'topic',
					'tag',
					'question',
					'options',
					'correctIndex',
					'legalBasis',
					'explanation',
					'optionExplanations'
				]
			}
		}
	},
	required: ['questions']
};

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const apiKey = getGeminiApiKey();
	if (!apiKey) {
		return json(COOLDOWN_PAYLOAD, { status: 429 });
	}

	const clientIp = resolveClientIp(request, getClientAddress);
	const today = todayKey();
	const ipRecord = ipQuotaMap.get(clientIp);
	if (ipRecord && ipRecord.date === today && ipRecord.count >= SERVER_IP_DAILY_LIMIT) {
		return json(COOLDOWN_PAYLOAD, { status: 429 });
	}

	let body: {
		title?: string;
		sourceText?: string;
		questionCount?: number;
		format?: 'mixed' | 'mcq' | 'tf';
		examStyle?: 'balanced' | 'situational' | 'codal';
	};
	try {
		body = await request.json();
	} catch {
		return json({ error: 'INVALID_BODY', message: 'Invalid JSON request body.' }, { status: 400 });
	}

	const sourceText = typeof body.sourceText === 'string' ? body.sourceText.trim().slice(0, 25_000) : '';
	if (sourceText.length < 100) {
		return json(
			{
				error: 'TOO_SHORT',
				message: 'No readable text found. If this is a scanned PDF, upload a text-based PDF or DOCX.'
			},
			{ status: 400 }
		);
	}

	const title = (typeof body.title === 'string' && body.title.trim()) || 'Custom Law Reviewer';
	const questionCount = [10, 20, 30].includes(Number(body.questionCount))
		? Number(body.questionCount)
		: 10;
	const format =
		body.format === 'mcq' || body.format === 'tf' || body.format === 'mixed'
			? body.format
			: 'mixed';
	const examStyle =
		body.examStyle === 'situational' || body.examStyle === 'codal' || body.examStyle === 'balanced'
			? body.examStyle
			: 'balanced';

	const formatDirective =
		format === 'tf'
			? 'Generate ONLY 2-option True or False items where `options` is strictly `["True", "False"]`.'
			: format === 'mcq'
				? 'Generate ONLY 4-option Multiple Choice items (`options` must have exactly 4 concise choices).'
				: 'Generate a mix of 4-option Multiple Choice items (~70%) and 2-option True or False items (`options: ["True", "False"]`, ~30%).';

	const styleDirective =
		examStyle === 'situational'
			? 'Prioritize short Philippine Bar-exam situational problems testing exceptions to general rules, doctrinal twists, and controlling Supreme Court rulings.'
			: examStyle === 'codal'
				? 'Prioritize codal provisions, mandatory concurring requisites/elements, periods, voting thresholds, and statutory distinctions.'
				: 'Balance short situational bar problems, exceptions to general rules, concurring requisites/elements, and jurisprudential doctrines.';

	const prompt = `You are a seasoned Philippine Law Professor and Bar Examiner creating a ${questionCount}-question mock exam for "${title}".

STRICT EXAMINER RULES:
1. Ground every single question STRICTLY in the uploaded reviewer text provided below. Do not invent facts or rules outside the text.
2. Prioritize:
   - Exceptions to general rules (tag: "exceptions")
   - Concurring requisites and elements (tag: "requisites")
   - Jurisprudential doctrines and case holdings (tag: "jurisprudence")
   - Legal effects, remedies, and liabilities (tag: "effects")
   - Codal definitions, periods, and thresholds (tag: "memorization")
3. ${formatDirective}
4. ${styleDirective}
5. Keep choices concise, clear, and mutually exclusive.
6. Provide a crisp Legal Basis (specific Article, Section, Rule, Statute, or Case from the text) and a 1-sentence Explanation for why the correct answer prevails, plus a 1-line explanation for each option in optionExplanations.
7. Generate exactly ${questionCount} questions.

=== UPLOADED REVIEWER TEXT ===
${sourceText}`;

	const models = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
	let lastStatus = 500;
	let lastErrorText = '';

	for (const model of models) {
		try {
			const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
			const res = await fetch(url, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					contents: [{ role: 'user', parts: [{ text: prompt }] }],
					generationConfig: {
						temperature: 0.35,
						responseMimeType: 'application/json',
						responseSchema: RESPONSE_SCHEMA
					}
				})
			});

			lastStatus = res.status;

			if (res.status === 429 || res.status === 503) {
				return json(COOLDOWN_PAYLOAD, { status: 429 });
			}

			if (!res.ok) {
				lastErrorText = await res.text();
				if (/RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(lastErrorText)) {
					return json(COOLDOWN_PAYLOAD, { status: 429 });
				}
				continue;
			}

			const data = await res.json();
			const rawJsonText =
				data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
			if (!rawJsonText) {
				continue;
			}

			const parsed = JSON.parse(rawJsonText);
			if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
				continue;
			}

			// Increment per-IP counter only on successful generation
			ipQuotaMap.set(clientIp, {
				date: today,
				count: (ipRecord && ipRecord.date === today ? ipRecord.count : 0) + 1
			});

			return json({ questions: parsed.questions, model });
		} catch (err) {
			lastErrorText = err instanceof Error ? err.message : String(err);
		}
	}

	if (lastStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(lastErrorText)) {
		return json(COOLDOWN_PAYLOAD, { status: 429 });
	}

	return json(COOLDOWN_PAYLOAD, { status: 429 });
};
