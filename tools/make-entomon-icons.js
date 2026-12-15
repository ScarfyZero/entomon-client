/**
 * Makes the 40x30 Teambuilder/party icons for Entomon from their battle sprites:
 * sprites/gen5/<id>.png (96x96 front sprites) -> sprites/entomonicons/<id>.png.
 * Each sprite is trimmed to its drawn part, shrunk to fit (never enlarged), and placed
 * centred and bottom-aligned, like the official icons.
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
const W = 40, H = 30, MARGIN = 1;

// the Entomon (dex number 20000 and up) in the built client data
global.window = global;
const { BattlePokedex } = require(path.join(root, 'data', 'pokedex.js'));
const entomon = Object.keys(BattlePokedex).filter(id => BattlePokedex[id].num >= 20000);

(async () => {
	fs.mkdirSync(out, { recursive: true });
	const missing = [];
	for (const id of entomon) {
		const file = path.join(src, `${id}.png`);
		if (!fs.existsSync(file)) {
			missing.push(id);
			continue;
		}
		const trimmed = await sharp(file).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
		const { width, height } = trimmed.info;
		const scale = Math.min(1, (W - 2 * MARGIN) / width, (H - 2 * MARGIN) / height);
		const w = Math.max(1, Math.round(width * scale));
		const h = Math.max(1, Math.round(height * scale));
		const icon = await sharp(trimmed.data).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
		await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
			.composite([{ input: icon, left: Math.floor((W - w) / 2), top: H - MARGIN - h }])
			.png()
			.toFile(path.join(out, `${id}.png`));
		console.log(`${id}: ${width}x${height} -> ${w}x${h}`);
	}
	if (missing.length) console.log(`No sprite (no icon made): ${missing.join(', ')}`);
})();
