// Builds the package: the WebAssembly with the pinned toolchain (`rust-toolchain.toml`, `--locked`), without SIMD as
// `pi-images.wasm` and with it as `pi-images.simd.wasm`, their sizes printed, then the TypeScript wrapper into `dist/`.
// Run: npm run build

import { execFileSync } from "node:child_process";
import { copyFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (command: string, args: string[]): void => {
	execFileSync(command, args, { cwd: root, stdio: "inherit" });
};

/** Builds the module into `file`; `config` adds to `.cargo/config.toml`, whose memory ceiling still applies. */
const wasm = (file: string, targetDir: string, config: string[] = []): void => {
	const target = ["--target", "wasm32-unknown-unknown", "--target-dir", targetDir];
	run("cargo", [...config, "build", "--locked", "--release", ...target, "-p", "pi-images"]);
	copyFileSync(`${root}${targetDir}/wasm32-unknown-unknown/release/pi_images.wasm`, `${root}${file}`);
	console.log(`${file}: ${statSync(`${root}${file}`).size} bytes`);
};

wasm("pi-images.wasm", "target");
// Its own target directory: the flag changes every crate, so sharing one would rebuild both every time.
wasm("pi-images.simd.wasm", "target/simd", [
	"--config",
	'target.wasm32-unknown-unknown.rustflags=["-C", "target-feature=+simd128"]',
]);
run(process.execPath, [`${root}node_modules/typescript/bin/tsc`, "-p", "tsconfig.json"]);
