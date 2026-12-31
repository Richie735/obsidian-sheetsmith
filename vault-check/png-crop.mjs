/*
 * **A rectangle cut out of a PNG**, for a shot that has to be taken of the
 * whole viewport and then cropped.
 *
 * `Page.captureScreenshot` given a `clip` moves the pointer's hover off the
 * element it rests on before it paints: measured in the running app, a hovered
 * snapshots window row matched `:hover` before a clipped capture and the modal's
 * backdrop did after, while a capture of the whole viewport left the row
 * hovered. So a shot of a hovered or pressed state is taken whole and cut here.
 *
 * Eight-bit, non-interlaced greyscale, RGB, grey-alpha and RGBA, which is what
 * Chromium writes; anything else throws rather than writing a wrong image.
 * Chunks before the first IDAT other than IHDR (a colour profile, a pixel
 * density) are carried across, so the crop is the same picture.
 */

import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** Bytes a pixel takes, by PNG colour type, at eight bits a sample. */
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

const chunk = (type, body) => {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(body.length, 0);
	head.write(type, 4, 'latin1');
	const tail = Buffer.alloc(4);
	tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
	return Buffer.concat([head, body, tail]);
};

const paeth = (a, b, c) => {
	const p = a + b - c;
	const pa = Math.abs(p - a);
	const pb = Math.abs(p - b);
	const pc = Math.abs(p - c);
	return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** A PNG's pixels, `bpp` bytes each and row after row, with its header and what else it carries. */
function decoded(png) {
	if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('cropPng: not a PNG.');
	let header = null;
	const extras = [];
	const data = [];
	for (let at = 8; at < png.length; ) {
		const length = png.readUInt32BE(at);
		const type = png.toString('latin1', at + 4, at + 8);
		const body = png.subarray(at + 8, at + 8 + length);
		at += 12 + length;
		if (type === 'IEND') break;
		if (type === 'IHDR') header = body;
		else if (type === 'IDAT') data.push(body);
		else if (data.length === 0) extras.push(chunk(type, body));
	}
	if (header === null) throw new Error('cropPng: no IHDR.');
	const width = header.readUInt32BE(0);
	const height = header.readUInt32BE(4);
	const [depth, colour] = [header[8], header[9]];
	if (depth !== 8 || !(colour in CHANNELS) || header[12] !== 0) {
		throw new Error(`cropPng: depth ${depth}, colour type ${colour}, interlace ${header[12]} is not read here.`);
	}
	const bpp = CHANNELS[colour];
	const stride = width * bpp;
	const raw = inflateSync(Buffer.concat(data));
	const pixels = Buffer.alloc(stride * height);
	for (let row = 0; row < height; row++) {
		const filter = raw[row * (stride + 1)];
		const from = row * (stride + 1) + 1;
		const out = row * stride;
		for (let i = 0; i < stride; i++) {
			const a = i >= bpp ? pixels[out + i - bpp] : 0;
			const b = row > 0 ? pixels[out - stride + i] : 0;
			const c = row > 0 && i >= bpp ? pixels[out - stride + i - bpp] : 0;
			const predictor = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
			if (predictor === undefined) throw new Error(`cropPng: filter ${filter} on row ${row}.`);
			pixels[out + i] = (raw[from + i] + predictor) & 255;
		}
	}
	return { width, height, bpp, stride, pixels, header, extras };
}

/** What color a PNG has at a point, in the image's own pixels: `[r, g, b]`, or null outside it. */
export function pixelsOf(png) {
	const { width, height, bpp, stride, pixels } = decoded(png);
	const at = (x, y) => {
		const [column, row] = [Math.floor(x), Math.floor(y)];
		if (column < 0 || row < 0 || column >= width || row >= height) return null;
		const from = row * stride + column * bpp;
		return bpp < 3 ? [pixels[from], pixels[from], pixels[from]] : [...pixels.subarray(from, from + 3)];
	};
	return { width, height, at };
}

/**
 * The part of `png` (a Buffer) inside `rect`, in the image's own pixels,
 * clamped to the image, as a new PNG Buffer.
 */
export function cropPng(png, rect) {
	const { width, height, bpp, stride, pixels, header, extras } = decoded(png);
	const x = Math.max(0, Math.min(width, Math.round(rect.x)));
	const y = Math.max(0, Math.min(height, Math.round(rect.y)));
	const w = Math.max(1, Math.min(width - x, Math.round(rect.width)));
	const h = Math.max(1, Math.min(height - y, Math.round(rect.height)));
	const line = w * bpp;
	const cropped = Buffer.alloc((line + 1) * h);
	for (let row = 0; row < h; row++) {
		const start = (y + row) * stride + x * bpp;
		pixels.copy(cropped, row * (line + 1) + 1, start, start + line);
	}
	const top = Buffer.from(header);
	top.writeUInt32BE(w, 0);
	top.writeUInt32BE(h, 4);
	return Buffer.concat([SIGNATURE, chunk('IHDR', top), ...extras, chunk('IDAT', deflateSync(cropped)), chunk('IEND', Buffer.alloc(0))]);
}
