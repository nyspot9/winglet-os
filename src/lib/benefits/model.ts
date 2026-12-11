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

const home = "https://www.hometax.go.kr/";
const taxPresets: {key:string;name:string;kind:TaxDetail["kind"];terms:string;source:string;checks:string[]}[] = [
  {key:"foreign",name:"국외근로소득",kind:"비과세",terms:"국제선 근무 및 해당 보수의 비과세 요건과 월별 급여명세서 반영액 확인. 이미 반영된 비과세는 추가 환급액으로 중복 계산하지 않음.",source:"https://www.law.go.kr/법령/소득세법시행령",checks:["급여명세서 확인","비과세 금액 및 적용 월 확인"]},
  {key:"union",name:"조종사노조비",kind:"세액공제",terms:"해당 귀속연도 노동조합 및 상급단체 회계공시 요건과 기부금 납입증명서 확인.",source:"https://labor.moel.go.kr/",checks:["회계공시 확인","납입증명서 확보"]},
  {key:"alpak",name:"ALPA-K 공제회·협회비",kind:"대상 미확인",terms:"공제회비의 세법상 공제 자격은 별개. 연말정산 증명서 발행 및 법적 근거 확인 전 절세액에 포함하지 않음.",source:"https://alpak.or.kr/",checks:["협회 문의","증명서 및 공제 근거 확인"]},
  {key:"mortgage",name:"장기주택저당차입금 이자",kind:"소득공제",terms:"귀속연도 세대 주택 수, 취득 당시 기준시가, 차입 및 상환 조건, 해당연도 공제한도 확인.",source:home,checks:["주택 수 확인","대출약정 및 이자상환증명서 확인"]},
  {key:"pension",name:"연금저축·IRP",kind:"세액공제",terms:"개인납입액, 총급여별 세액공제율, 합산한도 확인. 공제대상액에는 확인된 한도만 입력.",source:home,checks:["연금저축·IRP 납입내역 확인","합산한도 및 적용률 확인"]},
  {key:"creditunion",name:"직장신협 예탁금·출자금",kind:"과세특례",terms:"가입시점, 소득요건, 과세특례 대상 및 적용세율 확인. 입력률은 일반과세 대비 실제 세율 차이.",source:"https://www.cu.co.kr/",checks:["조합원 자격 확인","과세구분 및 소득요건 확인"]},
  {key:"donation",name:"고향사랑기부금",kind:"세액공제",terms:"주소지 제한 및 귀속연도 구간별 공제율 확인. 구간이 다르면 확인된 공제액을 별도 기록.",source:"https://ilovegohyang.go.kr/",checks:["기부 내역 확인","세액공제 대상 확인"]},
  {key:"dependents",name:"부양가족 인적공제",kind:"소득공제",terms:"나이·소득·생계 요건 및 다른 가족의 중복 공제 여부 확인.",source:home,checks:["부양가족 요건 확인","중복 공제 확인"]},
  {key:"insurance",name:"보장성보험료",kind:"세액공제",terms:"공제대상 보험 및 연간 합산한도 확인. 면허상실보험의 대상 여부는 상품별 확인.",source:home,checks:["보험료 납입증명서 확인","공제대상 여부 확인"]},
  {key:"medical",name:"의료비",kind:"세액공제",terms:"총급여 기준 문턱, 실손보험금 차감 및 대상별 공제율 확인.",source:home,checks:["의료비 간소화 자료 확인","실손보험금 차감 확인"]},
];

export const categories = [
  {key:"Protection",label:"공제·보장"},
  {key:"Finance",label:"금융"},
  {key:"Travel",label:"여행"},
  {key:"Life & Health",label:"생활·건강"}
] as const;
type Category = typeof categories[number]["key"];
type Preset = {key:string;name:string;category:Category;description:string;terms:string;source:string;checks:string[];aliases?:string[]};
export const benefitPresets: Preset[] = [
  {key:"alpak",name:"ALPA-K 조종사 공제회",category:"Protection",description:"자격 상실·소득 보호 / 원금 반환",terms:"조사 당시 월 공제회비 5만원, 협회비 별도. 실제 회비·지급 조건·반환율·가입 자격은 최신 공제회 규정과 협회 답변을 확인 후 기록. 세액공제 여부 미확인.",source:"https://alpak.or.kr/",checks:["가입 자격 및 최신 규정 확인","원금 반환 조건 확인","질병·자격상실 지급 조건 확인","가입 신청 및 첫 납입 확인"],aliases:["ALPA-K 공제회","조종사 공제회","ALPAK 공제회"]},
  {key:"union",name:"대한항공 조종사노조 공제",category:"Protection",description:"노조 자체 공제·조합비",terms:"노조 자체 공제제도 운영 여부와 가입·보상 조건을 내부 규정으로 확인. ALPA-K와 별도.",source:"",checks:["노조 자체 공제 운영 확인","중복 보장 확인"],aliases:["대한항공 조종사 노동조합","대한항공 조종사노조"]},
  {key:"lol",name:"Loss of Licence Insurance",category:"Protection",description:"면허·의학적 자격 상실 보험",terms:"APPN, Pilot SAAM 등 해외 보험은 후보이며 국내 거주자·면허·직업 가입 자격과 면책·보장 기간 미확인.",source:"https://appn.asso.fr/en/offer-active-pilots/",checks:["국내 거주자 가입 가능 확인","보험료·면책·보상 조건 확인"],aliases:["APPN","면허상실보험"]},
  {key:"selfinsurance",name:"회사 자체 보험·의료 보장",category:"Protection",description:"질병·상해·사망 및 해외 의료",terms:"회사 공개 복지 자료에 근거한 확인 항목. 본인·가족 적용 범위 및 비행 불가 시 급여 보전 조건은 사내 확인.",source:"https://www.koreanair.com/",checks:["사내 보험 보장표 확인","소득 보전 조건 확인"]},
  {key:"legal",name:"ALPA-K 법률 지원",category:"Protection",description:"운항 관련 법률지원",terms:"협회 심사 및 지원 기준 확인 필요. 무제한 무료 소송 지원으로 간주하지 않음.",source:"https://alpak.or.kr/",checks:["지원 대상 및 신청 절차 확인"]},
  {key:"creditunion",name:"대한항공 직장신협",category:"Finance",description:"출자금·예탁금·대출",terms:"조합원 가입 자격, 예탁금 금리, 출자금 반환 조건 및 과세특례는 최신 신협 안내 확인.",source:"https://www.cu.co.kr/",checks:["조합원 자격 확인","금리·출자금·과세 조건 확인"]},
  {key:"housing",name:"회사 주택구입·전세자금 지원",category:"Finance",description:"직원 주거 지원 및 대출",terms:"사내 복지 기준과 재직·주택 조건, 상환 방식 확인. 실제 대출 가능 금액 미확인.",source:"",checks:["대상 및 금리 확인","기존 대출과 비교"]},
  {key:"pension",name:"회사 개인연금 지원",category:"Finance",description:"개인연금 납입 지원",terms:"회사 지원금 및 본인 납입 방식, 세액공제 적용 여부를 급여명세서와 사내 규정으로 확인.",source:"",checks:["급여명세서 및 연금 납입 확인"]},
  {key:"professional",name:"조종사 전문직 대출",category:"Finance",description:"전문직 금융상품 비교",terms:"은행별 조종사 자격 인정, 금리, DSR, 중도상환 비용 확인. 신규 대출 가능 여부 미확인.",source:"",checks:["은행별 자격과 금리 확인","대환 비용 비교"]},
  {key:"military",name:"군인공제회·제대군인 금융 복지",category:"Finance",description:"전역자 자격별 혜택",terms:"전역자의 신규 가입·기존 회원 자격 및 제대군인 지원 자격은 개별 확인. 전역만으로 가입 가능하다고 단정하지 않음.",source:"https://www.mmaa.or.kr/",checks:["기존 회원 여부 확인","전역자 지원 자격 확인"]},
  {key:"stafftickets",name:"대한항공 직원 항공권",category:"Travel",description:"직원 본인·가족 할인 항공권",terms:"연간 배정, 탑승 우선순위, 세금 및 대상 가족 조건은 사내 직원 항공권 규정 확인.",source:"",checks:["연간 배정 및 사용 조건 확인"],aliases:["직원 항공권"]},
  {key:"zed",name:"ZED 제휴 항공권",category:"Travel",description:"제휴 항공사 직원 할인",terms:"myIDTravel 등 사내 예약 경로에서 제휴사, 좌석 등급, 미확정 탑승, 수수료를 확인.",source:"https://www.myidtravel.com/",checks:["제휴 항공사와 가격 확인","탑승 우선순위 확인"]},
  {key:"companion",name:"프레스티지 동반여행",category:"Travel",description:"사내 동반여행 복지",terms:"직원 단독 사용·동반자·좌석 등급 및 사용기간은 사내 최신 규정 확인.",source:"",checks:["사용 자격과 기한 확인"]},
  {key:"hotels",name:"Airline Hotel Rates",category:"Travel",description:"Marriott · Hilton · IHG",terms:"항공사 직원용 요금은 호텔·날짜별 제한. 직원 증빙과 실제 총액을 일반 요금과 비교.",source:"https://www.hiltonairlineemployeerates.com/",checks:["직원 요금 자격 확인","일반 요금과 총액 비교"]},
  {key:"id90",name:"ID90 Travel",category:"Travel",description:"항공사 직원 여행 할인",terms:"항공사 참여 여부 및 계정 인증, 호텔·렌터카 등의 실제 할인 조건 확인.",source:"https://www.id90travel.com/",checks:["항공사 인증 가능 여부 확인"]},
  {key:"resort",name:"회사 휴양시설·호텔 할인",category:"Travel",description:"콘도·휴양소·호텔",terms:"사내 예약 대상 시설, 신청 시기, 성수기 제한 및 비용을 확인.",source:"",checks:["사내 시설 목록과 예약 기간 확인"]},
  {key:"checkup",name:"건강검진·사내 의료 지원",category:"Life & Health",description:"정기 검진 및 의료 복지",terms:"회사 검진 연령·주기 및 대상 가족, 상담·의료 지원 범위를 확인. 개인 의료정보는 기록하지 않음.",source:"",checks:["검진 대상·주기 확인","신청 경로 확인"]},
  {key:"parking",name:"인천공항 주차보조비",category:"Life & Health",description:"정기권·CREWLINK 보조비",terms:"기존 Crew Administration 주차 관리에서 정기권 결제 및 보조비 신청을 확인.",source:"/module/crew",checks:["정기권 결제 확인","보조비 신청 및 지급 확인"]},
  {key:"payco",name:"PAYCO 식사·호텔 쿠폰",category:"Life & Health",description:"승무원 식사 및 레이오버 지원",terms:"공항별 사용처, 쿠폰 유효기간 및 합산 가능 여부를 사내 안내로 확인.",source:"",checks:["사용처 및 쿠폰 조건 확인"]},
  {key:"welfare",name:"사내 복지몰·선택적 복지",category:"Life & Health",description:"복지포인트·문화·생활 할인",terms:"복지포인트 대상 및 소멸 기한, 사내 할인 항목 확인.",source:"",checks:["잔여 포인트와 사용기한 확인"]},
  {key:"fitness",name:"체육시설·피트니스",category:"Life & Health",description:"사내 체육·수영 시설",terms:"직원 및 가족 이용 자격과 운영시간, 비용 확인.",source:"",checks:["이용 시설 및 신청 방법 확인"]},
  {key:"family",name:"교육·경조사·가족 복지",category:"Life & Health",description:"교육비·경조 지원·장기근속",terms:"가족 범위, 근속 요건 및 경조금·교육지원 신청 조건은 사내 규정 확인.",source:"",checks:["해당 복지 대상과 증빙 확인"]},
];
const normalized = (s:string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]/gu,"");
export function categoryFor(r:Benefit): string {
  const n=normalized(r.category);
  return categories.find(c=>normalized(c.key)===n||normalized(c.label)===n)?.key ?? r.category;
}
export function presetFor(r:Benefit) {
  return benefitPresets.find(p=>r.id==="benefit-"+p.key || [p.name,...(p.aliases??[])].some(n=>normalized(n)===normalized(r.name)));
}
export function addDefaults(records: Benefit[], year:number, includeBenefits=true): Benefit[] {
  const next=[...records];
  if(includeBenefits) for(const p of benefitPresets){
    if(next.length>=MAX_BENEFITS)break;
    if(next.some(r=>!r.tax && presetFor(r)?.key===p.key))continue;
    if(next.some(r=>r.id==="benefit-"+p.key))continue;
    next.push({...blankBenefit("benefit-"+p.key),name:p.name,category:p.category,terms:p.terms,source:p.source,checklist:p.checks.map(label=>({label,done:false}))});
  }
  for(const p of taxPresets){
    if(next.length>=MAX_BENEFITS)break;
    const id="tax-"+year+"-"+p.key;
    if(next.some(r=>r.id===id || (r.tax?.year===year && normalized(r.name)===normalized(p.name))))continue;
    next.push({...blankBenefit(id),name:p.name,category:"Tax & Deduction",tax:blankTax(year,p.kind),terms:p.terms,source:p.source,checklist:p.checks.map(label=>({label,done:false}))});
  }
  return next;
}
export function benefitSavings(records:Benefit[],year:number){
  return records.filter(r=>!r.tax).reduce((sum,r)=>sum+(r.savings?.[String(year)]??0),0);
}
export function isDefaultRecord(r:Benefit){return r.id.startsWith("benefit-")||/^tax-\d{4}-/.test(r.id);}
export function mergeImported(existing:Benefit[], incoming:Benefit[]):Benefit[]{
  const next=[...existing];
  for(const r of incoming){
    if(next.some(x=>x.id===r.id || (r.tax&&x.tax?.year===r.tax.year&&normalized(r.name)===normalized(x.name)) || (!r.tax&&!x.tax&&presetFor(r)&&presetFor(r)?.key===presetFor(x)?.key)))continue;
    next.push(r);
  }
  return next;
}
