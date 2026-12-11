import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

// The complete private home source is present in the deployed app, not in
// the public source snapshot. Patch just the menu registry; preserve its JSX,
// authentication, CSS, and the other navigation entries.
const entry = '  ["05","PILOT BENEFITS","Pilot Benefits","Mutual Aid · Insurance · Benefits · Tax","benefits","공제 · 복지 · 절세"],';
const anchor = /^([ \t]*\["04","MEDIA STUDIO","WINGLET Studio",[^\n]*\],)[ \t]*$/m;
function addBenefits(source) {
  if (!/const links\s*=\s*\[/.test(source) || !source.includes("/module/")) {
    throw Error("Home navigation structure changed; refusing to patch.");
  }
  const existing = source.match(/\["05","PILOT BENEFITS","Pilot Benefits",[^\n]*"benefits",[^\n]*\],/g) ?? [];
  if (existing.length === 1) return source;
  if (existing.length > 1 || /"benefits"\s*,/.test(source)) throw Error("Conflicting home benefits navigation entry.");
  if (!anchor.test(source)) throw Error("Expected fourth home menu is missing.");
  const next = source.replace(anchor, "$1\n" + entry);
  assert.equal((next.match(/\["05","PILOT BENEFITS","Pilot Benefits"/g) ?? []).length,1);
  return next;
}
const fixture = 'const links=[\n  ["04","MEDIA STUDIO","WINGLET Studio","Research","studio","콘텐츠 제작"],\n];\nconst route="/module/";';
const patched = addBenefits(fixture);
assert(patched.includes(entry));
assert.equal(addBenefits(patched),patched);
assert.throws(()=>addBenefits("unexpected"));
const careerEntry = '  ["06","CAREER MOBILITY","Career Mobility","Global Airlines · Eligibility · Career Strategy","career","외항사 · 이직 · 커리어"],';
function addCareer(source) {
  const existing = source.match(/\["06","CAREER MOBILITY","Career Mobility",[^\n]*"career",[^\n]*\],/g) ?? [];
  if(existing.length===1)return source;
  if(existing.length>1 || /"career"\s*,/.test(source))throw Error("Conflicting career navigation entry.");
  const anchor=/^([ \t]*\["05","PILOT BENEFITS","Pilot Benefits",[^\n]*\],)[ \t]*$/m;
  if(!anchor.test(source))throw Error("Expected fifth home menu is missing.");
  return source.replace(anchor,"$1\n"+careerEntry);
}
assert(addCareer(patched).includes(careerEntry));
assert.equal(addCareer(addCareer(patched)),addCareer(patched));
const companyEntry = '  ["07","COMPANY PORTAL","Company Portal","HANWAY · CrewLink · iFlight","company","회사 업무 · 통합 바로가기"],';
function addCompany(source) {
  const existing = source.match(/\["07","COMPANY PORTAL","Company Portal",[^\n]*"company",[^\n]*\],/g) ?? [];
  if(existing.length===1)return source;
  if(existing.length>1 || /"company"\s*,/.test(source))throw Error("Conflicting company navigation entry.");
  const anchor=/^([ \t]*\["06","CAREER MOBILITY","Career Mobility",[^\n]*\],)[ \t]*$/m;
  if(!anchor.test(source))throw Error("Expected sixth home menu is missing.");
  return source.replace(anchor,"$1\n"+companyEntry);
}
assert(addCompany(addCareer(patched)).includes(companyEntry));
assert.equal(addCompany(addCompany(addCareer(patched))),addCompany(addCareer(patched)));
const path = new URL("../src/app/page.tsx", import.meta.url);
const old = readFileSync(path,"utf8");
const next = addCompany(addCareer(addBenefits(old)));
if (next !== old) writeFileSync(path,next,"utf8");
console.log("Home navigation: 05 Pilot Benefits, 06 Career Mobility and 07 Company Portal verified");
