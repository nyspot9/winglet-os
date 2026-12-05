import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const source = dirname(require.resolve("pdfjs-dist/package.json"));
const target = "public/pdfjs/6.5.438";

await mkdir(target, { recursive: true });
await Promise.all([
  cp(join(source, "build/pdf.worker.min.mjs"), join(target, "pdf.worker.min.mjs")),
  ...["cmaps", "standard_fonts", "wasm"].map((directory) =>
    cp(join(source, directory), join(target, directory), { recursive: true }),
  ),
]);
