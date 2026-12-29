// The library in workerd (Cloudflare's runtime, through Miniflare), loaded as a Worker loads it: the same outputs as
// in Node for every case of `outputs.js`, and a 12-megapixel photo fitted within a Worker's 128 MB.
// Run: npm run build && npm run test:workerd

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compileImages, openImageJob } from "@earendil-works/pi-images";
import { Miniflare } from "miniflare";
import { cases, fitDigest } from "../outputs.js";
import { bytesOf, fixtures, job, WASM_PATH } from "../support.ts";

const SIMD_PATH = fileURLToPath(import.meta.resolve("@earendil-works/pi-images/pi-images.simd.wasm"));

let worker: Miniflare;
let simdWorker: Miniflare;

/** A worker running `test/workerd/worker.js` with the module at `wasmPath`. */
async function start(wasmPath: string): Promise<Miniflare> {
	const file = (path: string) => readFileSync(new URL(path, import.meta.url));
	const started = new Miniflare({
		compatibilityDate: "2026-07-01",
		modules: [
			{ type: "ESModule", path: "worker.js", contents: file("worker.js") },
			{ type: "ESModule", path: "index.js", contents: file("../../dist/index.js") },
			{ type: "ESModule", path: "outputs.js", contents: file("../outputs.js") },
			{ type: "CompiledWasm", path: "pi-images.wasm", contents: readFileSync(wasmPath) },
		],
	});
	await started.ready;
	return started;
}

before(async () => {
	[worker, simdWorker] = await Promise.all([start(WASM_PATH), start(SIMD_PATH)]);
});

after(() => Promise.all([worker.dispose(), simdWorker.dispose()]));

/** The answer of `target` for `bytes`. */
async function inWorkerd(bytes: Uint8Array, max: number, orientation: number, target = worker) {
	const response = await target.dispatchFetch(`http://worker/?max=${max}&orientation=${orientation}`, {
		method: "POST",
		body: bytes,
	});
	return (await response.json()) as { digest: unknown; memoryBytes: number };
}

describe("workerd", () => {
	it("gives Node's outputs for every case", async () => {
		for (const { file, max, orientation } of cases(fixtures)) {
			const bytes = bytesOf(file);
			const expected = await fitDigest(await job(), bytes, max, orientation);
			const { digest } = await inWorkerd(bytes, max, orientation);
			assert.deepEqual(digest, expected, `${file} ${max} ${orientation}`);
		}
	});

	it("fits a 12-megapixel photo well within a Worker's 128 MB", async () => {
		const bytes = bytesOf("large/photo-4000x3000.jpg");
		const { digest, memoryBytes } = await inWorkerd(bytes, 2000, 1);
		assert.deepEqual(digest, await fitDigest(await job(), bytes, 2000, 1));
		assert.ok(memoryBytes < 32 * 1024 * 1024, `${memoryBytes}`);
	});

	it("runs the SIMD module", async () => {
		const bytes = bytesOf("large/photo-4000x3000.jpg");
		const { digest, memoryBytes } = await inWorkerd(bytes, 2000, 1, simdWorker);
		const simd = await openImageJob(await compileImages(readFileSync(SIMD_PATH)));
		assert.deepEqual(digest, await fitDigest(simd, bytes, 2000, 1));
		assert.ok(memoryBytes < 32 * 1024 * 1024, `${memoryBytes}`);
	});
});
