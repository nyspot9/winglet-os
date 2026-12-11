import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { knowledgeAllowed } from "@/lib/knowledge/access";
import { knowledgeDb } from "@/lib/knowledge/db";
import { validBenefits } from "@/lib/benefits/model";
export const dynamic = "force-dynamic";
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: {"Cache-Control":"private, no-store"} });
async function account() {
  const user = await getUser();
  if (!user || !knowledgeAllowed(user)) return null;
  const id = (user as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 && id.length <= 255 ? id : null;
}
export async function GET() {
  const id = await account();
  if (!id) return reply({error:"접근 권한 또는 계정 식별자를 확인해 주세요."},403);
  try {
    const sql = knowledgeDb();
    const rows = await sql`SELECT records, revision FROM public.winglet_pilot_benefits WHERE account_id=${id}`;
    const records = rows[0]?.records ?? [];
    if (!validBenefits(records)) return reply({error:"저장된 데이터 형식 오류"},500);
    return reply({records, revision:Number(rows[0]?.revision ?? 0)});
  } catch { return reply({error:"복지 저장소 연결 실패"},503); }
}
export async function PUT(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({error:"WINGLET 화면에서 다시 시도해 주세요."},403);
  const id = await account();
  if (!id) return reply({error:"접근 권한이 없습니다."},403);
  const raw = await request.text();
  if (raw.length > 500000) return reply({error:"데이터 용량 초과"},413);
  let body;
  try { body = JSON.parse(raw); } catch { return reply({error:"잘못된 데이터"},400); }
  if (!body || !validBenefits(body.records) || !Number.isSafeInteger(body.revision) || body.revision < 0) return reply({error:"입력 형식을 확인해 주세요."},400);
  try {
    const sql = knowledgeDb();
    const rows = body.revision === 0
      ? await sql`INSERT INTO public.winglet_pilot_benefits (account_id, records, revision) VALUES (${id}, ${JSON.stringify(body.records)}::jsonb, 1) ON CONFLICT (account_id) DO NOTHING RETURNING revision`
      : await sql`UPDATE public.winglet_pilot_benefits SET records=${JSON.stringify(body.records)}::jsonb, revision=revision+1, updated_at=now() WHERE account_id=${id} AND revision=${body.revision} RETURNING revision`;
    if (!rows.length) return reply({error:"다른 기기에서 데이터가 변경되었습니다. 새로고침 후 다시 편집하세요."},409);
    return reply({revision:Number(rows[0].revision)});
  } catch { return reply({error:"저장 실패. 입력 내용은 화면에 유지됩니다."},503); }
}
