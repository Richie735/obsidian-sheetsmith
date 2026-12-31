import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { cropPng, pixelsOf } from './png-crop.mjs';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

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
	const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
	return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** An RGBA PNG of `pixels`, row `r` written with filter `r % 5`, so every filter is read. */
function encode(width, height, pixels, extras = []) {
	const stride = width * 4;
	const raw = Buffer.alloc((stride + 1) * height);
	for (let row = 0; row < height; row++) {
		const filter = row % 5;
		raw[row * (stride + 1)] = filter;
		for (let i = 0; i < stride; i++) {
			const at = row * stride + i;
			const a = i >= 4 ? pixels[at - 4] : 0;
			const b = row > 0 ? pixels[at - stride] : 0;
			const c = row > 0 && i >= 4 ? pixels[at - stride - 4] : 0;
			const predictor = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
			raw[row * (stride + 1) + 1 + i] = (pixels[at] - predictor) & 255;
		}
	}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header[8] = 8;
	header[9] = 6;
	return Buffer.concat([SIGNATURE, chunk('IHDR', header), ...extras, chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** The width, height and pixels of a PNG `cropPng` wrote: one IDAT, filter 0 on every row. */
function decode(png) {
	const width = png.readUInt32BE(16);
	const height = png.readUInt32BE(20);
	let at = 8;
	let idat = null;
	const types = [];
	while (at < png.length) {
		const length = png.readUInt32BE(at);
		const type = png.toString('latin1', at + 4, at + 8);
		types.push(type);
		if (type === 'IDAT') idat = png.subarray(at + 8, at + 8 + length);
		at += 12 + length;
	}
	const raw = inflateSync(idat);
	const rows = [];
	for (let row = 0; row < height; row++) {
		expect(raw[row * (width * 4 + 1)]).toBe(0);
		rows.push(raw.subarray(row * (width * 4 + 1) + 1, (row + 1) * (width * 4 + 1)));
	}
	return { width, height, pixels: Buffer.concat(rows), types };
}

describe('cropPng', () => {
	const width = 7;
	const height = 6;
	// Values that move every way between neighbours, so a wrong predictor shows.
	const pixels = Buffer.from(Array.from({ length: width * height * 4 }, (_, i) => (i * 37 + (i % 5) * 91) & 255));

	it('cuts the rectangle out exactly, whatever filter each row was written with', () => {
		const out = decode(cropPng(encode(width, height, pixels), { x: 2, y: 1, width: 3, height: 4 }));
		expect([out.width, out.height]).toEqual([3, 4]);
		const expected = [];
		for (let row = 1; row < 5; row++) expected.push(pixels.subarray((row * width + 2) * 4, (row * width + 5) * 4));
		expect(out.pixels.equals(Buffer.concat(expected))).toBe(true);
	});

	it('gives back the whole image for the whole rectangle', () => {
		const out = decode(cropPng(encode(width, height, pixels), { x: 0, y: 0, width, height }));
		expect(out.pixels.equals(pixels)).toBe(true);
	});

	it('clamps a rectangle that runs off the image', () => {
		const out = decode(cropPng(encode(width, height, pixels), { x: 5, y: 4, width: 10, height: 10 }));
		expect([out.width, out.height]).toEqual([2, 2]);
	});

	it('keeps a colour chunk ahead of the image data', () => {
		const srgb = chunk('sRGB', Buffer.from([0]));
		const out = decode(cropPng(encode(width, height, pixels, [srgb]), { x: 0, y: 0, width: 2, height: 2 }));
		expect(out.types).toEqual(['IHDR', 'sRGB', 'IDAT', 'IEND']);
	});

	it('refuses what is not a PNG', () => {
		expect(() => cropPng(Buffer.from('not a png at all'), { x: 0, y: 0, width: 1, height: 1 })).toThrow(/not a PNG/);
	});
});

describe('pixelsOf', () => {
	it('answers the color at a point, with or without a part of a pixel, and null outside the picture', () => {
		const [width, height] = [4, 6];
		const pixels = Buffer.from(Array.from({ length: width * height * 4 }, (_, i) => (i * 7) & 255));
		const image = pixelsOf(encode(width, height, pixels));
		expect([image.width, image.height]).toEqual([width, height]);
		for (const [x, y] of [[0, 0], [3, 5], [2, 4]]) expect(image.at(x + 0.6, y + 0.2)).toEqual([...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)]);
		expect([image.at(-1, 0), image.at(0, height), image.at(width, 0)]).toEqual([null, null, null]);
	});
});
