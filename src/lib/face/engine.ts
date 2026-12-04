import "server-only";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as ort from "onnxruntime-web";
import sharp from "sharp";
import {
  alignFace,
  ALIGN_SIZE,
  decodeYunet,
  DETECT_SIZE,
  normalize,
  pickFace,
  scaleDetection,
  similarityTransform,
  type YunetOutputs,
} from "./math";

ort.env.wasm.numThreads = 1;
ort.env.logLevel = "error";

const SESSION_OPTIONS: ort.InferenceSession.SessionOptions = { logSeverityLevel: 3 };

let sessions: Promise<{ detector: ort.InferenceSession; recognizer: ort.InferenceSession }> | null =
  null;

function loadSessions() {
  sessions ??= (async () => {
    const dir = join(process.cwd(), "models", "face");
    const bundled = join(dir, "ort-wasm-simd-threaded.wasm");
    const wasm = await access(bundled).then(
      () => bundled,
      () =>
        join(
          process.cwd(),
          "node_modules",
          "onnxruntime-web",
          "dist",
          "ort-wasm-simd-threaded.wasm",
        ),
    );
    ort.env.wasm.wasmBinary = new Uint8Array(await readFile(wasm));
    const [detector, recognizer] = await Promise.all([
      readFile(join(dir, "yunet.onnx")).then((model) =>
        ort.InferenceSession.create(model, SESSION_OPTIONS),
      ),
      readFile(join(dir, "sface_int8.onnx")).then((model) =>
        ort.InferenceSession.create(model, SESSION_OPTIONS),
      ),
    ]);
    return { detector, recognizer };
  })().catch((error: unknown) => {
    sessions = null;
    throw error;
  });
  return sessions;
}

export type FaceEmbedding =
  { kind: "ok"; embedding: Float32Array } | { kind: "tidak_ada_wajah" } | { kind: "banyak_wajah" };

export async function faceEmbedding(image: Uint8Array): Promise<FaceEmbedding> {
  const { detector, recognizer } = await loadSessions();
  const { data, info } = await sharp(image)
    .rotate()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgb = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const factor = Math.max(info.width, info.height) / DETECT_SIZE;
  const fitted = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
    .resize({
      width: Math.round(info.width / factor),
      height: Math.round(info.height / factor),
      fit: "fill",
    })
    .extend({
      right: DETECT_SIZE - Math.round(info.width / factor),
      bottom: DETECT_SIZE - Math.round(info.height / factor),
      background: { r: 0, g: 0, b: 0 },
    })
    .raw()
    .toBuffer();
  const plane = DETECT_SIZE * DETECT_SIZE;
  const input = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i += 1) {
    input[i] = fitted[i * 3 + 2] ?? 0;
    input[plane + i] = fitted[i * 3 + 1] ?? 0;
    input[plane * 2 + i] = fitted[i * 3] ?? 0;
  }
  const detected = await detector.run({
    [detector.inputNames[0] ?? "input"]: new ort.Tensor("float32", input, [
      1,
      3,
      DETECT_SIZE,
      DETECT_SIZE,
    ]),
  });
  const outputs: YunetOutputs = {};
  for (const [name, tensor] of Object.entries(detected)) {
    outputs[name] = tensor.data as Float32Array;
  }
  const pick = pickFace(decodeYunet(outputs).map((face) => scaleDetection(face, factor)));
  if (pick.kind !== "ok") return pick;
  const aligned = alignFace(rgb, info.width, info.height, similarityTransform(pick.face.landmarks));
  const embedded = await recognizer.run({
    [recognizer.inputNames[0] ?? "data"]: new ort.Tensor("float32", aligned, [
      1,
      3,
      ALIGN_SIZE,
      ALIGN_SIZE,
    ]),
  });
  const output = Object.values(embedded)[0];
  if (!output) throw new Error("Model sidik wajah tidak mengeluarkan hasil.");
  return { kind: "ok", embedding: normalize(output.data as Float32Array) };
}
