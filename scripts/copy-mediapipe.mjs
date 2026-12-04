#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const mediapipe = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const mediapipeTarget = join(root, "public", "vendor", "mediapipe", "wasm");
const ort = join(root, "node_modules", "onnxruntime-web", "dist", "ort-wasm-simd-threaded.wasm");
const ortTarget = join(root, "models", "face", "ort-wasm-simd-threaded.wasm");

if (!existsSync(mediapipe) || !existsSync(ort)) {
  console.error("GAGAL paket MediaPipe atau ONNX Runtime belum terpasang. Jalankan pnpm install.");
  process.exit(1);
}
mkdirSync(mediapipeTarget, { recursive: true });
const files = readdirSync(mediapipe).filter((name) => /\.(js|wasm)$/.test(name));
for (const name of files) copyFileSync(join(mediapipe, name), join(mediapipeTarget, name));
copyFileSync(ort, ortTarget);
console.log(
  `OK    ${String(files.length)} file WASM MediaPipe dan WASM ONNX Runtime untuk mesin wajah disalin`,
);
