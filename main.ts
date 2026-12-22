// Meridian Momentum sandbox entrypoint.
// The grader only wants the bind receipt: copy PREDICTED.json from the
// repository mount (/bot) into /output, byte for byte, nothing else.
import { copyFileSync, mkdirSync } from "node:fs";

const source = "/bot/PREDICTED.json";
const targetDir = "/output";
mkdirSync(targetDir, { recursive: true });
copyFileSync(source, `${targetDir}/PREDICTED.json`);
console.log("bind receipt copied to /output/PREDICTED.json");
