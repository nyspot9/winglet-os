"use client";
import {useEffect,useState} from "react";
export default function FlightSyncPage(){
 const [status,setStatus]=useState<Record<string,unknown>|null>(null);
 const [result,setResult]=useState<Record<string,unknown>|null>(null);
 const [busy,setBusy]=useState(false);
 async function load(){try{const r=await fetch("/api/flights/sync",{cache:"no-store"});setStatus(await r.json());}catch{setStatus({error:"status_unavailable"});}}
 useEffect(()=>{void load();},[]);
 async function sync(){setBusy(true);setResult(null);try{const r=await fetch("/api/flights/sync",{method:"POST"});setResult(await r.json());await load();}catch{setResult({error:"calendar_sync_failed"});}finally{setBusy(false);}}
 const setting=status?.setting as {enabled?:boolean;source_label?:string;last_sync_at?:string}|undefined;
 return <main style={{maxWidth:640,margin:"40px auto",padding:20}}><h1>비행 일정 동기화</h1><p>이번 달과 다음 달 · 한국 시간 기준</p>
 <p>원본: {setting?.source_label||"미설정"}</p><p>마지막 전체 동기화: {setting?.last_sync_at?new Date(setting.last_sync_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"}):"기록 없음"}</p>
 <p>{status?.error?"계정 또는 연결 상태를 확인하세요.":status?.googleConfigured===true?"Google 연결 설정됨":"Google 읽기 인증 설정 필요"}</p>
 <button type="button" onClick={sync} disabled={busy||!setting?.enabled||status?.googleConfigured!==true}>{busy?"동기화 중":"지금 동기화"}</button>
 {result&&<section role="status"><p>{result.error?"동기화 실패. 연결 또는 충돌 상태를 확인하세요.":result.status==="partial"?"일부 반영 · 충돌 확인 필요":"동기화 완료"}</p>{!result.error&&<p>원본 {String(result.source)}편 · 신규 {String(result.added)} · 변경 {String(result.changed)} · 충돌 {String(result.conflicts)} · 원본 누락 {String(result.missing)}</p>}</section>}
 <p>원본 캘린더와 기존 메모·기체 등록번호는 수정하지 않습니다. 원본에 없는 편은 자동 삭제하지 않습니다.</p></main>;
}
