// `pi-images.simd.wasm` against the default module: the same sizes and refusals for every fixture, the same pixels for
// lossless formats, and within one level for JPEG, whose decoder rounds differently with SIMD.
// Run: npm run build && npm test

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compileImages, openImageJob } from "@earendil-works/pi-images";
import { cases } from "./outputs.js";
import { bytesOf, decoded, fixtures, job } from "./support.ts";

const SIMD_PATH = fileURLToPath(import.meta.resolve("@earendil-works/pi-images/pi-images.simd.wasm"));
const simd = await compileImages(readFileSync(SIMD_PATH));

/** The largest difference between two images' samples. */
function largestDifference(a: Uint8Array, b: Uint8Array): number {
	assert.equal(a.length, b.length);
	return a.reduce((most, value, at) => Math.max(most, Math.abs(value - b[at]!)), 0);
}

describe("the SIMD module", () => {
	const all = [...cases(fixtures), { file: "large/photo-4000x3000.jpg", max: 1280, orientation: 1 }];
	for (const { file, max, orientation } of all) {
		it(`${file} ${max} ${orientation}: gives the default module's image`, async () => {
			const [plain, fast] = [await job(), await openImageJob(simd)];
			const bytes = bytesOf(file);
			assert.deepEqual(fast.fit(bytes, max, max, orientation), plain.fit(bytes, max, max, orientation));
			const off = largestDifference(decoded(fast.png()!.slice()).rgba, decoded(plain.png()!.slice()).rgba);
			assert.ok(off <= (file.endsWith(".jpg") ? 1 : 0), `${off} levels off`);
		});
	}

	it("keeps the memory ceiling: a decompression bomb traps", async () => {
		const images = await openImageJob(simd);
		assert.throws(() => images.fit(bytesOf("gif-bomb.gif"), 2000, 2000, 1));
	});
});
