export const statuses = ["검토 중", "신청 중", "가입 완료", "관리 대상", "종료"] as const;
export const MAX_BENEFITS = 100;
export const taxKinds = ["비과세", "소득공제", "세액공제", "과세특례", "대상 미확인"] as const;
export const taxEligibility = ["확인 필요", "적용 가능", "적용 제외"] as const;
export type TaxDetail = {
  year: number; kind: typeof taxKinds[number]; eligibility: typeof taxEligibility[number];
  eligibleAmount: number | null; rate: number | null; actualSaving: number | null;
};
export type Benefit = {
  id: string; name: string; category: string; status: typeof statuses[number];
  start: string; retirement: string; monthlyFee: number; paid: number; refundPercent: number | null;
  terms: string; source: string; checklist: { label: string; done: boolean }[];
  milestones: { date: string; label: string }[];
  tax?: TaxDetail;
  savings?: Record<string, number>;
};
const str = (x: unknown, max = 200) => typeof x === "string" && x.length <= max;
const num = (x: unknown, max = 1e10) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= max;
const date = (x: unknown) => typeof x === "string" && (x === "" || (/^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x));
const obj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
export function validBenefits(x: unknown): x is Benefit[] {
  return Array.isArray(x) && x.length <= MAX_BENEFITS && new Set(x.map(r => obj(r) ? r.id : null)).size === x.length &&
    x.every(r => obj(r) && str(r.id, 80) && !!r.id && str(r.name) && !!r.name && str(r.category) &&
      statuses.includes(r.status as typeof statuses[number]) && date(r.start) && date(r.retirement) &&
      num(r.monthlyFee) && num(r.paid) && (r.refundPercent === null || num(r.refundPercent,100)) &&
      str(r.terms,12000) && str(r.source,1000) && Array.isArray(r.checklist) && r.checklist.length <= 40 &&
      r.checklist.every(c => obj(c) && str(c.label,300) && typeof c.done === "boolean") &&
      Array.isArray(r.milestones) && r.milestones.length <= 40 &&
      r.milestones.every(m => obj(m) && date(m.date) && str(m.label,300)) &&
      (r.tax === undefined || validTax(r.tax)) &&
      (r.savings === undefined || (obj(r.savings) && Object.entries(r.savings).every(([y,v]) => /^\d{4}$/.test(y) && Number(y)>=2000 && Number(y)<=2100 && num(v)))));
}
export function blankBenefit(id: string): Benefit {
  return { id, name:"새 복지 항목", category:"Protection", status:"검토 중", start:"", retirement:"",
    monthlyFee:0, paid:0, refundPercent:null, terms:"", source:"", checklist:[], milestones:[] };
}
export function estimatedRefund(r: Benefit) {
  return r.refundPercent === null ? null : Math.round(r.paid * r.refundPercent / 100);
}

export function validTax(x: unknown): x is TaxDetail {
  return obj(x) && typeof x.year === "number" && Number.isInteger(x.year) && x.year >= 2000 && x.year <= 2100 &&
    taxKinds.includes(x.kind as TaxDetail["kind"]) && taxEligibility.includes(x.eligibility as TaxDetail["eligibility"]) &&
    (x.eligibleAmount === null || num(x.eligibleAmount)) &&
    (x.rate === null || num(x.rate,100)) &&
    (x.actualSaving === null || num(x.actualSaving));
}
export function blankTax(year: number, kind: TaxDetail["kind"] = "대상 미확인"): TaxDetail {
  return {year,kind,eligibility:"확인 필요",eligibleAmount:null,rate:null,actualSaving:null};
}
export function estimatedTaxSaving(t: TaxDetail): number | null {
  if (t.eligibility === "적용 제외") return 0;
  if (t.eligibility !== "적용 가능" || t.kind === "대상 미확인" || t.eligibleAmount === null || t.rate === null) return null;
  return Math.round(t.eligibleAmount * t.rate / 100);
}
