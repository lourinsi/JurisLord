import { prefs } from '$lib/stores/prefs.svelte';

const MUTE_STORAGE_KEY = 'juris_arcade_muted';

let ctx: AudioContext | null = null;
let mutedCache: boolean | null = null;
const activeOscillators = new Set<OscillatorNode>();

/** Immediately silences any currently scheduled 8-bit oscillators (useful on route unmount). */
export function silenceArcadeAudio(): void {
	for (const osc of activeOscillators) {
		try {
			osc.stop();
			osc.disconnect();
		} catch {
			// Ignore already-stopped oscillators
		}
	}
	activeOscillators.clear();
}

function ensureContext(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	if (!ctx) {
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return null;
		ctx = new AudioCtx();
	}
	if (ctx.state === 'suspended') {
		void ctx.resume();
	}
	return ctx;
}

export function getArcadeMuted(): boolean {
	if (mutedCache !== null) return mutedCache;
	if (typeof localStorage === 'undefined') return false;
	try {
		const stored = localStorage.getItem(MUTE_STORAGE_KEY);
		if (stored === '1') {
			mutedCache = true;
			return true;
		}
		if (stored === '0') {
			mutedCache = false;
			return false;
		}
	} catch {
		// Ignore storage restrictions
	}
	mutedCache = !prefs.value.soundEnabled;
	return mutedCache;
}

export function setArcadeMuted(muted: boolean): void {
	mutedCache = muted;
	if (typeof localStorage !== 'undefined') {
		try {
			localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
		} catch {
			// Ignore storage restrictions
		}
	}
}

function getPeakGain(basePeak: number): number {
	if (getArcadeMuted()) return 0;
	const volPct = prefs.value.soundVolume > 0 ? prefs.value.soundVolume : 70;
	return (Math.max(15, Math.min(100, volPct)) / 100) * basePeak;
}

function scheduleTone(
	audio: AudioContext,
	type: OscillatorType,
	startFreq: number,
	endFreq: number,
	startTime: number,
	duration: number,
	peakGain: number
): void {
	const osc = audio.createOscillator();
	const gain = audio.createGain();
	osc.type = type;
	osc.frequency.setValueAtTime(startFreq, startTime);
	if (endFreq !== startFreq) {
		osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
	}

	gain.gain.setValueAtTime(0.0001, startTime);
	gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
	gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

	osc.connect(gain);
	gain.connect(audio.destination);
	activeOscillators.add(osc);
	osc.onended = () => {
		activeOscillators.delete(osc);
		try {
			osc.disconnect();
			gain.disconnect();
		} catch {
			// Ignore cleanup errors
		}
	};
	osc.start(startTime);
	osc.stop(startTime + duration + 0.015);
}

/** Crisp 8-bit Chrome-Dino / retro upward jump chirp. */
export function playJump(): void {
	const peak = getPeakGain(0.16);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	scheduleTone(audio, 'square', 185, 540, now, 0.095, peak);
	scheduleTone(audio, 'triangle', 140, 380, now, 0.085, peak * 0.65);
}

/** Classic 8-bit coin/power-up chime on smashing a right answer (plus fanfare on 5-streak speed up). */
export function playCollect(tierUp = false): void {
	const peak = getPeakGain(0.18);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	if (tierUp) {
		// 4-note 8-bit speed-up fanfare: C6 -> E6 -> G6 -> C7
		const fanfare: [number, number, number][] = [
			[1046.5, 0, 0.075],
			[1318.51, 0.065, 0.075],
			[1567.98, 0.13, 0.085],
			[2093.0, 0.2, 0.22]
		];
		for (const [freq, offset, dur] of fanfare) {
			scheduleTone(audio, 'square', freq, freq, now + offset, dur, peak);
			scheduleTone(audio, 'triangle', freq * 0.5, freq * 0.5, now + offset, dur, peak * 0.55);
		}
		return;
	}

	// Classic 2-note coin chime: B5 (987.77 Hz) -> E6 (1318.51 Hz)
	scheduleTone(audio, 'square', 987.77, 987.77, now, 0.07, peak);
	scheduleTone(audio, 'square', 1318.51, 1318.51, now + 0.065, 0.19, peak);
	scheduleTone(audio, 'triangle', 659.25, 659.25, now + 0.065, 0.17, peak * 0.5);
}

/** Subtle 8-bit countdown tick during the last 2 seconds of the Question Flash overlay. */
export function playCountdownTick(urgent = false): void {
	const peak = getPeakGain(0.09);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	const freq = urgent ? 880 : 660;
	scheduleTone(audio, 'square', freq, freq, now, 0.04, peak);
}

/** Crisp 8-bit launch whoosh when dismissing Question Flash into the Sprint Wave. */
export function playSprintLaunch(): void {
	const peak = getPeakGain(0.14);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	scheduleTone(audio, 'triangle', 190, 720, now, 0.12, peak);
	scheduleTone(audio, 'square', 280, 880, now + 0.02, 0.09, peak * 0.65);
}

/** Gritty low 8-bit objection buzzer when Juris Lord trips on a wrong answer. */
export function playTrip(): void {
	const peak = getPeakGain(0.22);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	scheduleTone(audio, 'square', 175, 118, now, 0.11, peak);
	scheduleTone(audio, 'square', 124, 78, now + 0.1, 0.17, peak);
	scheduleTone(audio, 'triangle', 110, 65, now, 0.26, peak * 0.8);
}

/** Retro 8-bit chomp + descending arcade Game Over sequence. */
export function playGameOver(): void {
	const peak = getPeakGain(0.2);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	// Initial chomp crunch
	scheduleTone(audio, 'square', 280, 90, now, 0.09, peak * 1.1);

	// Descending 8-bit defeat cadence: G4 -> F#4 -> F4 -> E4 -> C4
	const notes: [number, number, number][] = [
		[392.0, 0.1, 0.12],
		[369.99, 0.22, 0.12],
		[349.23, 0.34, 0.12],
		[329.63, 0.46, 0.15],
		[261.63, 0.61, 0.34]
	];
	for (const [freq, offset, dur] of notes) {
		scheduleTone(audio, 'square', freq, freq * 0.98, now + offset, dur, peak * 0.9);
		scheduleTone(audio, 'triangle', freq * 0.5, freq * 0.49, now + offset, dur, peak * 0.7);
	}
}

/** High-energy 8-bit critical hit impact + Motion to Quash granted slash burst. */
export function playCrit(): void {
	const peak = getPeakGain(0.22);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	// Rapid 8-bit power-slash sweep + heavy bass thump
	scheduleTone(audio, 'square', 523.25, 1567.98, now, 0.085, peak);
	scheduleTone(audio, 'triangle', 160, 62, now, 0.14, peak * 1.05);

	// Sparkling critical hit arpeggio: G5 -> C6 -> E6 -> G6 -> C7
	const sparkle: [number, number, number][] = [
		[783.99, 0.07, 0.055],
		[1046.5, 0.115, 0.055],
		[1318.51, 0.16, 0.06],
		[1567.98, 0.21, 0.07],
		[2093.0, 0.27, 0.22]
	];
	for (const [freq, offset, dur] of sparkle) {
		scheduleTone(audio, 'square', freq, freq, now + offset, dur, peak * 0.85);
		scheduleTone(audio, 'triangle', freq * 0.5, freq * 0.5, now + offset, dur, peak * 0.55);
	}
}

/** Triumphant 8-bit Pokémon-style boss victory fanfare ("CASE DISMISSED!"). */
export function playVictory(): void {
	const peak = getPeakGain(0.2);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	// Classic upbeat 8-bit victory cadence: C5 -> E5 -> G5 -> C6 (triplets) -> G5 -> A5 -> B5 -> C6!
	const melody: [number, number, number][] = [
		[523.25, 0.0, 0.09],
		[659.25, 0.095, 0.09],
		[783.99, 0.19, 0.09],
		[1046.5, 0.29, 0.18],
		[783.99, 0.49, 0.09],
		[880.0, 0.59, 0.09],
		[987.77, 0.69, 0.1],
		[1046.5, 0.8, 0.36]
	];
	for (const [freq, offset, dur] of melody) {
		scheduleTone(audio, 'square', freq, freq, now + offset, dur, peak * 0.88);
		scheduleTone(audio, 'triangle', freq * 0.5, freq * 0.5, now + offset, dur, peak * 0.6);
	}
	// Final bright fifth harmony on the last chord
	scheduleTone(audio, 'square', 1567.98, 1567.98, now + 0.8, 0.34, peak * 0.45);
}

/** Subtle, soft tactile mechanical keyswitch thock for Juris Type (respects arcade mute toggle). */
export function playKeyClick(): void {
	const peak = getPeakGain(0.065);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	const jitter = 0.96 + Math.random() * 0.08;

	// Fast 2ms-attack mechanical switch body + crisp keycap transient
	const bodyOsc = audio.createOscillator();
	const bodyGain = audio.createGain();
	bodyOsc.type = 'triangle';
	bodyOsc.frequency.setValueAtTime(310 * jitter, now);
	bodyOsc.frequency.exponentialRampToValueAtTime(110 * jitter, now + 0.024);
	bodyGain.gain.setValueAtTime(0.0001, now);
	bodyGain.gain.linearRampToValueAtTime(peak, now + 0.002);
	bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

	bodyOsc.connect(bodyGain);
	bodyGain.connect(audio.destination);
	activeOscillators.add(bodyOsc);
	bodyOsc.onended = () => {
		activeOscillators.delete(bodyOsc);
		try {
			bodyOsc.disconnect();
			bodyGain.disconnect();
		} catch {
			// Ignore cleanup errors
		}
	};
	bodyOsc.start(now);
	bodyOsc.stop(now + 0.03);

	const transientOsc = audio.createOscillator();
	const transientGain = audio.createGain();
	transientOsc.type = 'sine';
	transientOsc.frequency.setValueAtTime(1120 * jitter, now);
	transientOsc.frequency.exponentialRampToValueAtTime(420 * jitter, now + 0.009);
	transientGain.gain.setValueAtTime(0.0001, now);
	transientGain.gain.linearRampToValueAtTime(peak * 0.42, now + 0.0015);
	transientGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.01);

	transientOsc.connect(transientGain);
	transientGain.connect(audio.destination);
	activeOscillators.add(transientOsc);
	transientOsc.onended = () => {
		activeOscillators.delete(transientOsc);
		try {
			transientOsc.disconnect();
			transientGain.disconnect();
		} catch {
			// Ignore cleanup errors
		}
	};
	transientOsc.start(now);
	transientOsc.stop(now + 0.015);
}

/** Muted low tactile clack when a wrong keystroke is pressed in Juris Type. */
export function playKeyError(): void {
	const peak = getPeakGain(0.11);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	scheduleTone(audio, 'triangle', 175, 92, now, 0.065, peak);
	scheduleTone(audio, 'square', 138, 82, now, 0.05, peak * 0.42);
}

/** Crisp celebratory completion chime when finishing a Juris Type provision or Blitz sprint. */
export function playTypingComplete(): void {
	const peak = getPeakGain(0.17);
	if (peak <= 0) return;
	const audio = ensureContext();
	if (!audio) return;

	const now = audio.currentTime;
	const notes: [number, number, number][] = [
		[523.25, 0.0, 0.075], // C5
		[659.25, 0.065, 0.075], // E5
		[783.99, 0.13, 0.085], // G5
		[1046.5, 0.2, 0.26] // C6
	];
	for (const [freq, offset, dur] of notes) {
		scheduleTone(audio, 'triangle', freq, freq, now + offset, dur, peak);
		scheduleTone(audio, 'square', freq, freq, now + offset, dur, peak * 0.38);
	}
	scheduleTone(audio, 'triangle', 1318.51, 1318.51, now + 0.2, 0.24, peak * 0.45);
}
