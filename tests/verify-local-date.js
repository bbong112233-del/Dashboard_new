// 날짜는 보는 사람의 달력(한국 시간) 기준이어야 한다.
// 예전에는 toISOString()(UTC)을 써서, 한국 0~9시에 등록하면 등록일이 하루 전으로 찍히고
// 등록 당일 오후가 되면 '1일 경과'로 보였다. 시계를 그 시각으로 고정해 확인한다.
const {launch,URL,FIXTURE}=require('./_harness');
const ok=[], bad=[];
function chk(n,c,d){ (c?ok:bad).push(n+(d?' — '+d:'')); }

(async()=>{
  const b=await launch();
  // 한국 2026-11-24 08:30 (= UTC 2026-11-23 23:30) — 두 날짜가 서로 다른 시각
  const ctx=await b.newContext({viewport:{width:1500,height:900}, timezoneId:'Asia/Seoul'});
  await ctx.clock.setFixedTime(new Date('2026-11-23T23:30:00Z'));
  const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(800);
  await p.evaluate(()=>{const g=document.getElementById('auth-gate'); if(g)g.remove();
    try{ localStorage.setItem('memo_author_name','박정주'); }catch(e){}});
  await p.setInputFiles('#file-input',FIXTURE); await p.waitForTimeout(5000);

  const R=await p.evaluate(()=>{
    const rows=(window._allRows||[]); const i=rows[2];
    const k=i.firm+'|||'+i.cos+'|||'+i.ind;
    window.LS_MGMT[k]={checked:false,memo:'날짜 확인용',memoDate:new Date().toISOString(),memoBy:'박정주'};
    actAdd(k,'조명','박정주'); lsSave();
    const a=actList(k)[0];
    const 전날 = _dLocalISO(new Date(Date.now()-90*86400000));
    return { utc:new Date().toISOString().slice(0,10),
             local:_dLocalISO(),
             등록일:a.date,
             오늘경과:_dDaysBetween(a.date,_dLocalISO()),
             구십일:_dDaysBetween(전날,_dLocalISO()),
             key:k };
  });
  chk('이 시각엔 UTC 날짜와 한국 날짜가 다르다(검증 조건)', R.utc!==R.local, R.utc+' vs '+R.local);
  chk('제안 등록일이 한국 날짜로 기록된다', R.등록일===R.local, R.등록일+' (기대 '+R.local+')');
  chk('예전 방식(UTC)이었다면 하루 전이었다', R.등록일!==R.utc, 'UTC='+R.utc);
  chk('오늘 등록 → 경과 0일', R.오늘경과===0, String(R.오늘경과));
  chk('90일 전 → 경과 90일', R.구십일===90, String(R.구십일));

  // 화면(제안 현황 뷰)에도 0일로 보인다
  await p.click('.tab[data-tab="memo"]'); await p.waitForTimeout(1500);
  await p.evaluate(()=>{const b=document.querySelector('.memo-view-btn[data-view="act"]'); if(b)b.click();});
  await p.waitForTimeout(900);
  const V=await p.evaluate(()=>{
    const tr=[...document.querySelectorAll('#memo-sheet-tbody tr')];
    if(!tr.length) return null;
    const td=tr[0].querySelectorAll('td');
    return { 날짜:td[4]?td[4].innerText.trim():'', 경과:td[5]?td[5].innerText.trim():'' };
  });
  chk('제안 현황 화면: 등록일이 한국 날짜', V && V.날짜===R.local, JSON.stringify(V));
  chk('제안 현황 화면: 경과 0일', V && V.경과==='0일', JSON.stringify(V));

  chk('JS 오류 없음', errs.length===0, errs.join(' | '));
  ok.forEach(t=>console.log('  ✓ '+t));
  bad.forEach(t=>console.log('  ✗ '+t));
  console.log(`통과 ${ok.length} / 실패 ${bad.length}`);
  await b.close();
  process.exit(bad.length?1:0);
})();
