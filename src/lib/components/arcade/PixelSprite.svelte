<script lang="ts">
	import { drawSprite, getArcadePalette, type ArcadePalette } from '$lib/arcadeSprites';
	import { theme } from '$lib/stores/theme.svelte';

	let {
		matrix,
		scale = 3,
		flipX = false,
		pad = 2,
		inkOverride,
		midOverride,
		bgOverride,
		class: className = '',
		ariaLabel
	}: {
		matrix: readonly string[];
		scale?: number;
		flipX?: boolean;
		pad?: number;
		inkOverride?: string;
		midOverride?: string;
		bgOverride?: string;
		class?: string;
		ariaLabel?: string;
	} = $props();

	let canvasEl = $state<HTMLCanvasElement | undefined>(undefined);

	const cols = $derived(matrix[0]?.length ?? 16);
	const rows = $derived(matrix.length || 16);
	const pixelScale = $derived(Math.max(1, Math.round(scale)));
	const canvasW = $derived(cols * pixelScale + pad * 2);
	const canvasH = $derived(rows * pixelScale + pad * 2);

	$effect(() => {
		const canvas = canvasEl;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const dark = theme.resolved === 'dark';
		const base = getArcadePalette(dark);
		const palette: ArcadePalette = {
			...base,
			ink: inkOverride ?? base.ink,
			mid: midOverride ?? base.mid,
			bg: bgOverride ?? base.bg
		};

		ctx.imageSmoothingEnabled = false;
		ctx.clearRect(0, 0, canvasW, canvasH);
		drawSprite(ctx, matrix, pad, pad, pixelScale, palette, flipX);
	});
</script>

<canvas
	bind:this={canvasEl}
	width={canvasW}
	height={canvasH}
	aria-label={ariaLabel}
	aria-hidden={ariaLabel ? undefined : true}
	class={`block [image-rendering:pixelated] ${className}`}
></canvas>
