import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const stream = "BT /F1 12 Tf 50 100 Td (WINGLET INDEX TEST) Tj ET\n";
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "endstream",
];
let source = "%PDF-1.4\n";
const offsets = [0];
for (const [i, object] of objects.entries()) {
  offsets.push(Buffer.byteLength(source));
  source += (i + 1) + " 0 obj\n" + object + "\nendobj\n";
}
const xref = Buffer.byteLength(source);
source += "xref\n0 6\n0000000000 65535 f \n";
for (const offset of offsets.slice(1)) source += String(offset).padStart(10, "0") + " 00000 n \n";
source += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
const require = createRequire(import.meta.url);
const root = dirname(require.resolve("pdfjs-dist/package.json"));
const task = getDocument({ data: new Uint8Array(Buffer.from(source)), useSystemFonts: false, disableFontFace: true,
  standardFontDataUrl: join(root, "standard_fonts") + sep });
try {
  const pdf = await task.promise;
  assert.equal(pdf.numPages, 1);
  const page = await pdf.getPage(1);
  const text = await page.getTextContent();
  assert.match(text.items.map(item => item.str || "").join(" "), /WINGLET INDEX TEST/);
  page.cleanup();
  console.log("Server PDF parser smoke test passed");
} finally {
  await task.destroy();
}
