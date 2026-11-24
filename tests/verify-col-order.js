// 표 머리글을 끌어 옮겨 열 순서를 바꾼다 (이 컴퓨터에만 저장).
// 핵심: 머리글만 움직이고 숫자는 제자리에 남는 일이 없어야 한다.
const {launch,URL}=require('./_harness');
const XLSX=require('xlsx');
const path=require('path');
const ok=[], bad=[];
function chk(n,c,d){ (c?ok:bad).push(n+(d?' — '+d:'')); }

const SRC=path.resolve(__dirname,'.fixture','sample.xlsx');
const OUT=path.resolve(__dirname,'.fixture','colorder.xlsx');
const BR=['계양','디월트','마끼다 충전','밀워키','보쉬AC','아임삭'];
const CT=['A-벌브(전구형)','LED PAR','LED T5'];

async function dragCol(p, fromK, toK){
  await p.evaluate(([a,bk])=>{
    const q=k=>document.querySelector('th[data-colk="'+k+'"]');
    const dt=new DataTransfer(), f=q(a), t=q(bk);
    f.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));
    t.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));
    t.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
    f.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:dt}));
  },[fromK,toK]);
  await p.waitForTimeout(600);
}
const heads = (p,sel) => p.evaluate(s=>[...document.querySelectorAll(s)].map(t=>t.textContent.replace(/[↺▼▲↕]/g,'').trim()), sel);
const cells = (p,sel) => p.evaluate(s=>[...document.querySelectorAll(s)].map(t=>t.textContent.trim()), sel);

(async()=>{
  // 브랜드·대분류를 채운 가상 데이터
  const wb=XLSX.readFile(SRC);
  const raw=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:null});
  const bi=raw[1].indexOf('브랜드'), mi=raw[1].indexOf('대분류');
  let n=0; for(let i=2;i<raw.length;i++){ if(!raw[i])continue; raw[i][bi]=BR[n%BR.length]; raw[i][mi]=CT[n%CT.length]; n++; }
  const wb2=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2,XLSX.utils.aoa_to_sheet(raw),'pivot'); XLSX.writeFile(wb2,OUT);

  const b=await launch();
  const p=await b.newPage({viewport:{width:1600,height:950}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(()=>{const g=document.getElementById('auth-gate'); if(g)g.remove(); try{localStorage.removeItem('col_order');}catch(e){}});
  await p.setInputFiles('#file-input',OUT); await p.waitForTimeout(4500);
  await p.click('.tab[data-tab="brand"]'); await p.waitForTimeout(1300);

  const h0=await heads(p,'#brand-thead th');
  const r0=await cells(p,'#brand-tbody tr:first-child td');
  chk('기본 순서: 매출액이 4번째', h0[3]==='매출액', h0.join('|'));
  const 매출값=r0[3];

  // 매출액(cur)을 성장율(gr) 뒤로 옮긴다
  await dragCol(p,'cur','gr');
  const h1=await heads(p,'#brand-thead th'), r1=await cells(p,'#brand-tbody tr:first-child td');
  chk('머리글에서 매출액이 성장율 뒤로', h1.indexOf('매출액')===h1.indexOf('성장율')+1, h1.join('|'));
  chk('숫자도 같이 따라간다(머리글만 움직이지 않는다)', r1[h1.indexOf('매출액')]===매출값, r1[h1.indexOf('매출액')]+' (기대 '+매출값+')');
  chk('나머지 열은 머리글-숫자 짝이 유지된다',
      r1[h1.indexOf('전년 매출액')]===r0[h0.indexOf('전년 매출액')] &&
      r1[h1.indexOf('거래처수')]===r0[h0.indexOf('거래처수')], JSON.stringify(r1.slice(0,4)));
  chk('이 컴퓨터에 저장된다', await p.evaluate(()=>/\"cur\"/.test(localStorage.getItem('col_order')||'')),
      await p.evaluate(()=>localStorage.getItem('col_order')));

  // 팝업에도 같은 순서가 적용되고, 머리글 클릭 정렬은 그대로 동작
  await p.evaluate(()=>{const r=document.querySelector('#brand-tbody tr.brand-row'); if(r)r.click();});
  await p.waitForTimeout(1200);
  const hp=await heads(p,'#drill-thead th');
  chk('팝업 머리글도 바뀐 순서', hp.indexOf('매출액')===hp.indexOf('성장율')+1, hp.join('|'));
  const before=await cells(p,'#drill-tbody tr:first-child td');
  await p.evaluate(()=>{const th=document.querySelector('#drill-thead th[data-mpk="cmp"]'); if(th)th.click();});
  await p.waitForTimeout(700);
  const after=await cells(p,'#drill-tbody tr:first-child td');
  chk('머리글 클릭 정렬이 여전히 동작(드래그와 충돌 없음)', before[0]!==after[0] || before[1]!==after[1],
      (before[0]||'')+' → '+(after[0]||''));
  await p.evaluate(()=>closeDrill()); await p.waitForTimeout(400);

  // 카테고리 시트는 별개로 관리된다
  await p.click('.tab[data-tab="category"]'); await p.waitForTimeout(1300);
  const hc=await heads(p,'#cat-thead th');
  chk('카테고리 시트는 영향 없음(기본 순서)', hc[3]==='매출액', hc.join('|'));
  await dragCol(p,'gr','cmp');
  const hc2=await heads(p,'#cat-thead th');
  // 왼쪽으로 끌면 끌어다 놓은 자리에 들어간다(그 자리에 있던 열은 오른쪽으로 밀림)
  chk('카테고리도 따로 옮길 수 있다', hc2.indexOf('성장율')===hc2.indexOf('전년 매출액')-1, hc2.join('|'));
  chk('카테고리 순서는 브랜드와 별개로 저장', await p.evaluate(()=>{
        try{ var o=JSON.parse(localStorage.getItem('col_order')||'{}'); return !!(o.brand&&o.cat); }catch(e){ return false; }
      }), await p.evaluate(()=>localStorage.getItem('col_order')));

  // 새로고침해도 유지
  await p.reload(); await p.waitForTimeout(700);
  await p.evaluate(()=>{const g=document.getElementById('auth-gate'); if(g)g.remove();});
  await p.setInputFiles('#file-input',OUT); await p.waitForTimeout(4500);
  await p.click('.tab[data-tab="brand"]'); await p.waitForTimeout(1300);
  const h2=await heads(p,'#brand-thead th');
  chk('새로고침 후에도 순서 유지', h2.join('|')===h1.join('|'), h2.join('|'));

  // ↺ 로 되돌리기
  await p.evaluate(()=>{const b=document.querySelector('#brand-thead .col-reset-btn'); if(b)b.click();});
  await p.waitForTimeout(700);
  const h3=await heads(p,'#brand-thead th');
  chk('↺ 누르면 기본 순서로', h3.join('|')===h0.join('|'), h3.join('|'));
  chk('되돌린 뒤 ↺ 버튼은 사라진다', await p.evaluate(()=>!document.querySelector('#brand-thead .col-reset-btn')));

  chk('JS 오류 없음', errs.length===0, errs.join(' | '));
  ok.forEach(t=>console.log('  ✓ '+t));
  bad.forEach(t=>console.log('  ✗ '+t));
  console.log(`통과 ${ok.length} / 실패 ${bad.length}`);
  await b.close();
  process.exit(bad.length?1:0);
})();
