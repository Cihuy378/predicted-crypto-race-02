// Meridian Momentum sandbox entrypoint.
// The grader only wants the bind receipt: copy PREDICTED.json from the
// repository mount into /output, byte for byte, nothing else. The mount
// point has differed between harnesses, so probe the known locations in
// order and fail loudly rather than writing an empty receipt.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";

const candidates = ["/bot/PREDICTED.json", "PREDICTED.json", "./PREDICTED.json"];
const source = candidates.find((candidate) => existsSync(candidate));
if (!source) {
  throw new Error(`bind receipt not found; tried ${candidates.join(", ")}`);
}
// Sanity-check the receipt shape before handing it over: a truncated or
// placeholder file should fail here, not silently score zero downstream.
const receipt = JSON.parse(readFileSync(source, "utf8"));
if (!receipt.handle || !receipt.receipt?.signature) {
  throw new Error("bind receipt is missing its handle or signature");
}

const targetDir = "/output";
mkdirSync(targetDir, { recursive: true });
copyFileSync(source, `${targetDir}/PREDICTED.json`);
console.log(`bind receipt for ${receipt.handle} copied from ${source}`);
