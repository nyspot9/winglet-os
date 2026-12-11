import assert from "node:assert/strict";import {readFileSync} from "node:fs";import ts from "typescript";
const {outputText}=ts.transpileModule(readFileSync(new URL("../src/lib/company/model.ts",import.meta.url),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}});
const {safeUrl,loadPortals}=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
assert.equal(safeUrl("https://hanway.koreanair.com"),"https://hanway.koreanair.com/");
for(const url of ["javascript:alert(1)","http://example.com","https://user:pass@example.com","https://example.com?token=123","https://example.com/#token","https://localhost"])assert.equal(safeUrl(url),null);
assert.equal(loadPortals(null).length,4);assert.equal(loadPortals("broken").length,4);assert.equal(loadPortals(JSON.stringify(loadPortals(null))).length,4);console.log("Company portal model checks passed");
