'use strict';
window.MapData = (() => {
 const FLOORS={'S棟':['B1','B2','1F','2F','3F'],'L棟':['階不明','B3','B2','B1','1F'],'W棟':['1F','2F','3F'],'講堂':['階不明'],'体育館':['階不明']};
 const ALLOCATION=[['s01','S棟','製図室 横の壁','B3','P'],['s02','S棟','イノベーションハブ','B3','D'],['s03','S棟','エレベーターホール','B1','D'],['s04','S棟','L棟 S棟連絡通路','B1','P'],['s05','S棟','S9、S11近く 壁','B1','P'],['l01','L棟','ロッカー横 壁','B1','P'],['w01','W棟','学生掲示板','B1','P'],['w02','W棟','食堂入口側 柱①','B2','P'],['w03','W棟','食堂入口側 柱②','B2','P'],['w04','W棟','食堂 Ns 階段','B1','P'],['w05','W棟','ラウンジ','B2','D'],['w06','W棟','Ns スタジオ','B3','P'],['w07','W棟','食堂上 お一人様席 横 壁','B2','D'],['a01','講堂','講堂','B3','P'],['g01','体育館','体育館','B1','P']];
 const VERSION='2026-12-11T09:10:00.000Z';
 const blank=()=>({enabled:false,poster:'2027 A3',heading:'共通',nature:'未確認',status:'未着手',date:'',memo:''});
 const rank=p=>Object.keys(FLOORS).indexOf(p.building)*10000+FLOORS[p.building].indexOf(p.floor)*1000+p.id;
 function nextCode(building,used){const prefix=({'講堂':'a','体育館':'g'})[building]||building[0]?.toLowerCase()||'p';let n=1;while(used.has(prefix+String(n).padStart(2,'0')))n++;return prefix+String(n).padStart(2,'0');}
 function migrate(raw){
  const old=Array.isArray(raw)?raw:raw?.placements;if(!Array.isArray(old))throw Error('旧形式の場所配列がありません。');
  const places=old.map(p=>{const a=ALLOCATION.find(a=>a[1]===p.building&&a[2]===p.name);return {id:p.id,building:p.building,floor:p.floor,name:p.name,positionNote:p.positionNote||'',x:p.x,y:p.y,code:a?.[0]||'',order:1};});
  const used=new Set(places.map(p=>p.code).filter(Boolean));places.filter(p=>!p.code).forEach(p=>{p.code=nextCode(p.building,used);used.add(p.code);});
  [...places].sort((a,b)=>rank(a)-rank(b)).forEach((p,i)=>p.order=i+1);
  const plans=[{id:'current-2026',name:'2026 現状',year:2026,assignments:{}},{id:'b-2027',name:'2027 案B（骨格共通・見出し3種）',year:2027,assignments:{}},{id:'c-2027',name:'2027 案C（通過型P・滞留型D）',year:2027,assignments:{}}];
  places.forEach(p=>{const original=old.find(x=>x.id===p.id),a=ALLOCATION.find(a=>a[0]===p.code);plans[0].assignments[p.id]={...blank(),enabled:true,poster:original.poster||'2026 校内掲示用',status:original.status||'掲示中',date:original.date||'',memo:original.memo||''};plans[1].assignments[p.id]={...blank(),enabled:true,heading:a?.[3]||'共通',nature:a?.[4]==='D'?'滞留型':'通過型'};plans[2].assignments[p.id]={...blank(),enabled:true,heading:a?.[4]||'P',nature:a?.[4]==='D'?'滞留型':'通過型'};});
  const defaults=window.SHARED_DATA?.plans.find(p=>p.id==='bplus-2027');
  const plus=JSON.parse(JSON.stringify(plans[1]));plus.id='bplus-2027';plus.name='2027 案B+（色のシリーズ）';
  places.forEach(p=>{const source=window.SHARED_DATA?.places.find(s=>s.code===p.code),a=source&&defaults?.assignments[source.id];Object.assign(plus.assignments[p.id],{heading:'',headline:a?.headline||'',...(a?{theme:a.theme,secondTheme:a.theme}:{})});if(p.code==='g01')p.positionNote=p.positionNote||'体育館が避難所に指定されているか未確認。印刷前に確かめる';});plans.push(plus);
  return {schemaVersion:2,dataVersion:VERSION,updatedAt:VERSION,settings:{baseUrl:'https://readyorlab.com/'},places,plans};
 }
 function validate(input){
  if(Array.isArray(input)||input?.placements)return validate(migrate(input));const d=JSON.parse(JSON.stringify(input));
  if(d?.schemaVersion!==2||!Array.isArray(d.places)||!Array.isArray(d.plans)||d.places.length>1000||!d.plans.length||d.plans.length>100)throw Error('場所と案を含む形式2のデータが必要です。');
  if(!Number.isFinite(Date.parse(d.dataVersion))||!Number.isFinite(Date.parse(d.updatedAt)))throw Error('更新日時が不正です。');const text=(v,max=10000)=>typeof v==='string'&&v.length<=max;
  const ids=new Set(),codes=new Set();for(const p of d.places){
   if(!Number.isSafeInteger(p.id)||p.id<1||ids.has(p.id)||!FLOORS[p.building]?.includes(p.floor)||!text(p.name,200)||!p.name.trim()||!text(p.positionNote)||!text(p.code,30)||! /^[a-z][a-z0-9-]*$/.test(p.code)||codes.has(p.code)||!Number.isInteger(p.order)||p.order<1)throw Error('場所の番号・識別子・棟・階・順番を確認してください。');
   if(!(p.x==null&&p.y==null)&&![p.x,p.y].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1))throw Error('座標は0〜1の組、未配置は両方nullにしてください。');ids.add(p.id);codes.add(p.code);
  }
  const planIds=new Set();for(const plan of d.plans){if(!text(plan.id,100)||!plan.id||planIds.has(plan.id)||!text(plan.name,200)||!plan.name.trim()||!Number.isInteger(plan.year)||plan.year<2000||plan.year>2200||!plan.assignments||typeof plan.assignments!=='object')throw Error('案の名前・ID・年を確認してください。');planIds.add(plan.id);
   for(const p of d.places){const a=plan.assignments[p.id];if(!a||typeof a.enabled!=='boolean'||!['poster','heading','nature','status','date','memo'].every(k=>text(a[k]))||!['未着手','掲示中','はがした','貼り替え済み'].includes(a.status)||a.date&&!/^\d{4}-\d{2}-\d{2}$/.test(a.date))throw Error('各場所の割当・状態・日付を確認してください。');}
  }
  for(const plan of d.plans)for(const a of Object.values(plan.assignments)){if(a.headline!=null&&!text(a.headline,200))throw Error('見出しの文言は200文字以内にしてください。');for(const k of ['theme','secondTheme'])if(a[k]!=null&&!Object.hasOwn(window.POSTER_THEMES,a[k]))throw Error('テーマ色が不正です。');}
  if(!planIds.has('current-2026'))throw Error('2026 現状の案を残してください。');const u=new URL(d.settings?.baseUrl);if(!['https:','http:'].includes(u.protocol))throw Error('URL は http または https にしてください。');return d;
 }
 return {FLOORS,ALLOCATION,VERSION,blank,migrate,validate,nextCode};
})();
