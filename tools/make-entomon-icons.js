/**
 * Makes the 40x30 Teambuilder/party icons for Entomon from their battle sprites:
 * sprites/gen5/<id>.png (96x96 front sprites) -> sprites/entomonicons/<id>.png,
 * plus the placeholder icon (sprites/gen5/entomon-placeholder.png -> sprites/entomonicons/entomon-placeholder.png).
 *
 * Each sprite is trimmed to its drawn part, then made easier to read at icon size before it is shrunk:
 * thin lines are thickened (each pixel takes the strongest ink around it, over a radius that grows with
 * how much the sprite is shrunk) and darkened; after shrinking, faint edge pixels are made more opaque.
 * The icon is placed centred and bottom-aligned, like the official icons.
 *
 * Re-run after replacing or adding sprites, from this repo's folder:
 *   node tools/make-entomon-icons.js
 * Uses sharp from the parent pokemon-showdown-client folder's node_modules.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'sprites', 'gen5');
const out = path.join(root, 'sprites', 'entomonicons');
const PLACEHOLDER = 'entomon-placeholder';
const W = 40, H = 30, MARGIN = 1;
// Tuning (each can be overridden from the environment to try other looks, e.g. DARKEN=0.4):
/** how dark lines get: each colour channel is multiplied by this (0 = black, 1 = unchanged) */
const DARKEN = +(process.env.DARKEN || 0.55);
/** extra opacity for the shrunk icon's partly transparent pixels (anti-aliased edges) */
const ALPHA_BOOST = +(process.env.ALPHA_BOOST || 1.3);
/** brush shape: pixels within squared distance r*r + BRUSH; 0 = a plus shape at r = 1 (thinner), 1 = a full square */
const BRUSH = +(process.env.BRUSH || 0);

/** ink strength of a pixel: opaque and dark counts most */
const ink = (d, i) => d[i + 3] * (1 - (d[i] + d[i + 1] + d[i + 2]) / (3 * 255 * 2));

/** thicken: every pixel becomes the strongest-ink pixel within `r` (a round brush), then darken */
function thickenAndDarken(data, width, height, r) {
	const outBuf = Buffer.alloc(data.length);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			let best = (y * width + x) * 4, bestInk = ink(data, best);
			for (let dy = -r; dy <= r; dy++) {
				const yy = y + dy;
				if (yy < 0 || yy >= height) continue;
				for (let dx = -r; dx <= r; dx++) {
					const xx = x + dx;
					if (xx < 0 || xx >= width || dx * dx + dy * dy > r * r + (r ? BRUSH : 0)) continue;
					const j = (yy * width + xx) * 4;
					const k = ink(data, j);
					if (k > bestInk) { best = j; bestInk = k; }
				}
			}
			const o = (y * width + x) * 4;
			outBuf[o] = Math.round(data[best] * DARKEN);
			outBuf[o + 1] = Math.round(data[best + 1] * DARKEN);
			outBuf[o + 2] = Math.round(data[best + 2] * DARKEN);
			outBuf[o + 3] = data[best + 3];
		}
	}
	return outBuf;
}

async function makeIcon(id) {
	const trimmed = await sharp(path.join(src, `${id}.png`)).trim({ threshold: 1 }).ensureAlpha()
		.raw().toBuffer({ resolveWithObject: true });
	const { width, height } = trimmed.info;
	const scale = Math.min(1, (W - 2 * MARGIN) / width, (H - 2 * MARGIN) / height);
	// a line 1 source pixel wide shrinks to `scale` icon pixels: thicken so it ends up about 1 icon pixel wide
	const radius = Math.max(0, Math.round((1 / scale - 1) / 2));
	const bold = thickenAndDarken(trimmed.data, width, height, radius);
	const w = Math.max(1, Math.round(width * scale));
	const h = Math.max(1, Math.round(height * scale));
	const small = await sharp(bold, { raw: { width, height, channels: 4 } })
		.resize(w, h, { kernel: 'lanczos3' }).raw().toBuffer();
	for (let i = 3; i < small.length; i += 4) small[i] = Math.min(255, Math.round(small[i] * ALPHA_BOOST));
	const icon = await sharp(small, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
	await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
		.composite([{ input: icon, left: Math.floor((W - w) / 2), top: H - MARGIN - h }])
		.png()
		.toFile(path.join(out, `${id}.png`));
	console.log(`${id}: ${width}x${height} -> ${w}x${h} (lines thickened by ${radius}px)`);
}

// the Entomon (dex number 20000 and up) in the built client data
global.window = global;
const { BattlePokedex } = require(path.join(root, 'data', 'pokedex.js'));
const entomon = Object.keys(BattlePokedex).filter(id => BattlePokedex[id].num >= 20000);

(async () => {
	fs.mkdirSync(out, { recursive: true });
	const missing = [];
	for (const id of [...entomon, PLACEHOLDER]) {
		if (!fs.existsSync(path.join(src, `${id}.png`))) {
			missing.push(id);
			continue;
		}
		await makeIcon(id);
	}
	if (missing.length) console.log(`No sprite (the client shows the placeholder): ${missing.join(', ')}`);
})();
