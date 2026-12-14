'use strict';
const {FLOORS,blank,validate,nextCode}=window.MapData;
const KEY='ron-poster-map-v2',OLD_KEY='ron-poster-map-v1';
const STATUSES=['未着手','掲示中','はがした','貼り替え済み'];
const HEADINGS=['共通','B1','B2','B3','P','D'],NATURES=['未確認','通過型','滞留型'];
const ANCHORS={'S棟':[.49,.52],'L棟':[.30,.62],'W棟':[.29,.23]};
const COLORS={'共通':'#1e6b45','B1':'#1e6b45','B2':'#236b9a','B3':'#8a4c86','P':'#a56514','D':'#236b9a','未確認':'#647268','通過型':'#a56514','滞留型':'#236b9a'};
const DIFFS={'継続':['#1e6b45','='],'新規':['#236b9a','＋'],'取りやめ':['#ad3c32','−'],'変更':['#a56514','△'],'対象外':['#647268','·']};
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x));
const options=(a,v)=>[...new Set([...a,v])].filter(x=>x!=null).map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('');
const initial=validate(window.SHARED_DATA||window.PLACEMENTS);
let data=clone(initial),boot='',planId=data.plans[0].id,targetId=data.plans[1]?.id,compare=false,color='plain',view='全体図',floor='B1',selected=null,editing=false,page='map';
try{const saved=localStorage.getItem(KEY),old=localStorage.getItem(OLD_KEY);if(saved)data=validate(JSON.parse(saved));else if(old){data=validate(JSON.parse(old));data.dataVersion='1970-01-01T00:00:00.000Z';boot='旧データを変換しました。現在の編集を JSON に書き出して保管できます。';}}catch(e){boot='保存データを読み込めませんでした。共有の初期データを表示しています。';}
function ensureAdopted(){
 if(!data.plans.some(p=>p.id==='bplus-2027')){
  const plus=clone(initial.plans.find(p=>p.id==='bplus-2027'));
  plus.assignments=Object.fromEntries(data.places.map(p=>{const source=initial.places.find(s=>s.code===p.code);return [p.id,clone(source?plus.assignments[source.id]:blank())];}));
  data.plans.push(plus);
 }
 data.plans.forEach(p=>p.adopted=p.id==='bplus-2027');
}
ensureAdopted();
planId=data.plans.find(p=>p.adopted).id;targetId=data.plans[1]?.id||planId;
const checks=window.PosterChecks;
let undoId=null,undoTimer;
const plusMode=()=>planId==='bplus-2027';
const plan=()=>data.plans.find(x=>x.id===planId),target=()=>data.plans.find(x=>x.id===targetId)||plan();
const assignment=(p,pl=plan())=>pl.assignments[p.id];
function notify(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').hidden=true,6000);}
function save(){data.updatedAt=new Date().toISOString();try{localStorage.setItem(KEY,JSON.stringify(data));$('#save-status').textContent='このブラウザに保存済み '+new Date().toLocaleTimeString('ja-JP');}catch(e){$('#save-status').textContent='自動保存できません。JSON に書き出してください。';notify('保存できません。JSON に書き出して保管してください。');}$('#load-shared').disabled=true;}
function diff(p){const a=assignment(p),b=assignment(p,target());if(!a.enabled&&!b.enabled)return '対象外';if(!a.enabled)return '新規';if(!b.enabled)return '取りやめ';return ['poster','heading','headline','nature','theme','secondTheme'].some(k=>a[k]!==b[k])?'変更':'継続';}
const headline=a=>a.headline??window.FLYER_MOCKS[a.heading]?.lines.join('／')??a.heading;
function describe(a){const m=window.FLYER_MOCKS[a.heading];return a.enabled?`${a.poster} / ${a.headline!=null?headline(a):a.heading+(m?' '+m.label+'：'+m.lines.join(''):'')} / ${a.nature}${a.theme?' / 前期 '+themeName(a.theme)+' / 後期 '+themeName(a.secondTheme):''}`:'貼らない';}
function difference(p){if(!compare)return '比較なし';const a=assignment(p),b=assignment(p,target());return `${diff(p)}：${describe(a)} → ${describe(b)}`;}
function imageFor(b,f){return b==='全体図'||!ANCHORS[b]?'images/overview.png':`images/${b[0]}-${f==='階不明'?'all':f}.png`;}
function visible(b=view,f=floor){return data.places.filter(p=>b==='全体図'?!ANCHORS[p.building]:p.building===b&&p.floor===f);}
function active(p){return assignment(p).enabled||compare&&assignment(p,target()).enabled;}
function ink(a){return color==='plain'?'#1e6b45':color==='theme'?(window.POSTER_THEMES[a.theme]?.base||'#647268'):COLORS[a[color]]||'#647268';}
function marker(p){const a=assignment(p),b=assignment(p,target()),d=diff(p),direct=view==='全体図';if(!active(p)&&!editing)return '';
 return `<button class="marker ${direct?'pin':''} ${selected===p.id?'selected':''} ${!active(p)?'inactive':''} ${compare?'compared':''}" data-pick="${p.id}" style="left:${p.x*100}%;top:${p.y*100}%;--ink:${compare?DIFFS[d][0]:ink(a)};--base:${ink(a)};--target:${ink(b)}" aria-label="${esc(p.code+' '+p.name+' '+(compare?difference(p):describe(a)))}" title="${esc(compare?difference(p):p.name)}"><span class="number">${p.id}</span>${compare?`<span class="base-ring ${a.enabled?'':'absent'}"></span><span class="target-ring ${b.enabled?'':'absent'}"></span><b class="diff-symbol">${DIFFS[d][1]}</b>`:''}${plusMode()&&a.enabled&&checks.done(p.id)?'<span class="check-badge" aria-label="貼った">✓</span>':''}${direct?`<small>${esc(p.name)}</small>`:''}</button>`;
}
function cluster(b,[x,y]){const ps=data.places.filter(p=>p.building===b),count=ps.filter(p=>assignment(p).enabled).length,to=ps.filter(p=>assignment(p,target()).enabled).length,changes=ps.filter(p=>['新規','取りやめ','変更'].includes(diff(p))).length;return `<button class="marker cluster" data-building="${b}" style="left:${x*100}%;top:${y*100}%" aria-label="${b} ${count}枚${compare?' → '+to+'枚':''}">${plusMode()?ps.filter(p=>assignment(p).enabled&&checks.done(p.id)).length+'/'+count:count}<small>${b} ${plusMode()?ps.filter(p=>assignment(p).enabled&&checks.done(p.id)).length+'/'+count:count+'枚'}${compare?' → '+to+'枚':''}</small>${compare?`<em>△${changes}</em>`:''}</button>`;}
function legend(){let h='<span>● 数字＝その棟の枚数</span><span class="pin-key">◆ ピン＝1か所</span>';if(compare)h+='<span>同じ座標に重ねて表示：外周＝基準 / 内周＝比較、破線＝貼らない</span>'+Object.entries(DIFFS).filter(([k])=>k!=='対象外').map(([k,[c,s]])=>`<span style="color:${c}">${s} ${k}${k==='変更'?'：ポスター・見出し・性質・テーマ色':''}</span>`).join('');if(color!=='plain'){const vals=color==='theme'?Object.keys(window.POSTER_THEMES):[...new Set(data.places.flatMap(p=>[assignment(p)[color],...(compare?[assignment(p,target())[color]]:[])]))];h+=vals.map(v=>`<span style="color:${color==='theme'?'#20372b':COLORS[v]||'#647268'}">${color==='theme'?themeBadge(v)+' '+esc(window.POSTER_THEMES[v]?.meaning||'')+' → '+esc(window.POSTER_THEMES[v]?.places||''):'● '+esc(v)}</span>`).join('');h+='<span>棟の丸は集計です。色分けは詳細図のピンで確認できます。</span>';}$('#legend').innerHTML=h;}
function showPage(name){page=name;document.querySelectorAll('[id^="page-"]').forEach(e=>e.hidden=e.id!=='page-'+name);document.querySelectorAll('[data-page]').forEach(e=>e.classList.toggle('active',e.dataset.page===name));}
function go(b,f){view=b;floor=f||FLOORS[b]?.[0]||'階不明';$('#zoom').value=100;setZoom();showPage('map');render();}
function pick(id){const p=data.places.find(x=>x.id===id);if(!p)return;selected=id;go(ANCHORS[p.building]?p.building:'全体図',p.floor);}
const THEMES=window.POSTER_THEMES;
const themeName=k=>THEMES[k]?THEMES[k].name+'・'+THEMES[k].card:'未指定';
const themeBadge=k=>THEMES[k]?`<span class="theme-badge"><i style="background:${THEMES[k].base}"></i>${esc(themeName(k))}</span>`:'';
const themeInfo=a=>a.theme?`<span class="theme-info">前期 ${themeBadge(a.theme)} / 後期 ${themeBadge(a.secondTheme)}</span>`:'';
const MOCKS={...window.FLYER_MOCKS};
const plusShared=(window.SHARED_DATA||initial).plans.find(p=>p.id==='bplus-2027');
for(const p of (window.SHARED_DATA||initial).places){const a=plusShared?.assignments[p.id];if(a?.headline!=null)MOCKS['bplus-'+String(p.id).padStart(2,'0')]={label:themeName(a.theme),lines:a.headline.split('／'),theme:a.theme,headline:a.headline};}
for(const [key,t] of Object.entries(THEMES))MOCKS['color-'+key]={...MOCKS['bplus-'+String(t.representative).padStart(2,'0')]};
function mockCard(key,label='',count=''){
 const m=MOCKS[key];if(!m)return '<p class="small muted">この見出しは見本なし</p>';
 return `<figure class="mock-card"><button type="button" data-mock="${key}" aria-label="${esc(m.label)}の見本を拡大"><img src="images/mock/${key}.png" alt="${esc(m.label+'：'+m.lines.join(''))}" width="620" height="877"></button><figcaption>${label?`<b>${esc(label)}</b><br>`:''}<strong>${/^B[123]$/.test(key)?key+' ':''}${esc(m.label)}</strong><p>${m.lines.map(esc).join('<br>')}</p>${esc(count)}</figcaption></figure>`;
}
function mockKey(pl,a,second=false){if(!a.enabled)return null;if(a.headline!=null){const theme=second?a.secondTheme:a.theme;return Object.keys(MOCKS).find(k=>k.startsWith('bplus-')&&MOCKS[k].headline===a.headline&&MOCKS[k].theme===theme)||null;}return MOCKS[a.heading]?a.heading:pl.id==='current-2026'?'current':null;}
function renderMocks(p){
 const a=p&&assignment(p),b=p&&assignment(p,target()),ka=a&&mockKey(plan(),a),kb=b&&mockKey(target(),b);
 $('#detail-mocks').innerHTML=p&&compare&&ka!==kb?`<p>変更前 → 変更後</p><div class="mock-pair"><div>${ka?mockCard(ka,'変更前'): '<p>変更前：見本なし / '+esc(describe(a))+'</p>'}</div><div>${kb?mockCard(kb,'変更後'):'<p>変更後：見本なし / '+esc(describe(b))+'</p>'}</div></div>`:ka&&ka!=='current'?mockCard(ka)+themeInfo(a)+(a.secondTheme?'<details><summary>後期の見本</summary>'+mockCard(mockKey(plan(),a,true))+'</details>':''):p&&a.headline!=null?'<p class="small muted">この色と文言の組み合わせは見本なし。共有データを更新して見本を再生成してください。</p>':'';
 if(p&&compare&&ka!==kb)$('#detail-mocks').innerHTML+=`<div class="mock-pair"><div>${themeInfo(a)}</div><div>${themeInfo(b)}</div></div>`;
 $('#theme-meanings').innerHTML=Object.entries(THEMES).map(([k,t])=>`<tr><td>${themeBadge(k)}</td><td>${esc(t.card)}</td><td>${esc(t.meaning)}</td><td>${esc(t.places)}</td></tr>`).join('');
 const plus=data.plans.find(pl=>pl.id==='bplus-2027');
 $('#bplus-gallery').innerHTML=(plus&&Object.values(plus.assignments).some(a=>a.headline!=null)?data.places:(window.SHARED_DATA||initial).places).map(p=>{const a=plus?.assignments[p.id]?.headline!=null?plus.assignments[p.id]:plusShared?.assignments[p.id];if(a?.headline==null)return '';const label=p.id+'. '+p.name+' / '+themeName(a.theme),key=mockKey(plus||plan(),{...a,enabled:true});return key?mockCard(key,label):`<figure class="mock-card"><figcaption><b>${esc(label)}</b><p>${a.headline.split('／').map(esc).join('<br>')}</p><p>この組み合わせは見本なし</p></figcaption></figure>`;}).join('');
 $('#color-gallery').innerHTML=Object.keys(THEMES).map(k=>mockCard('color-'+k)).join('');
 const bp=data.plans.find(pl=>pl.id==='b-2027');
 const currentPlan=data.plans.find(pl=>pl.id==='current-2026');
 $('#mock-gallery').innerHTML=Object.keys(window.FLYER_MOCKS).map(k=>mockCard(k,'',k==='current'?`基準 ${data.places.filter(p=>assignment(p,currentPlan).enabled).length}か所`:`${k} ${bp?data.places.filter(p=>assignment(p,bp).enabled&&assignment(p,bp).heading===k).length:0}か所`)).join('');
}
function renderBuildingList(){
 const section=$('#building-places');section.hidden=view==='全体図';if(section.hidden)return;
 const ps=data.places.filter(p=>p.building===view),row=p=>{const a=assignment(p),m=MOCKS[a.heading];return `<button type="button" data-pick="${p.id}" class="${p.floor===floor?'this-floor':'other-floor'}" title="${esc(describe(a))}"><b>${p.id}. ${esc(p.name)}</b><span>${esc(p.floor+' / '+(a.enabled?headline(a)+(a.headline==null&&m?' '+m.label:'')+' / '+a.nature:'貼らない'))}</span>${themeInfo(a)}</button>`;};
 section.innerHTML=`<h2>この棟の場所</h2><h3>${esc(floor)}</h3>${ps.filter(p=>p.floor===floor).map(row).join('')||'<p class="small muted">この階の場所はありません。</p>'}${ps.some(p=>p.floor!==floor)?'<h3>他の階・押すと移動</h3>'+ps.filter(p=>p.floor!==floor).sort((a,b)=>FLOORS[view].indexOf(a.floor)-FLOORS[view].indexOf(b.floor)||a.id-b.id).map(row).join(''):''}`;
}
const buildingPlaces=document.createElement('section');buildingPlaces.id='building-places';buildingPlaces.className='card';$('aside').prepend(buildingPlaces);
const detailMocks=document.createElement('div');detailMocks.id='detail-mocks';$('#detail-compare').after(detailMocks);
const modal=document.createElement('dialog');modal.id='mock-modal';modal.setAttribute('aria-labelledby','mock-modal-title');modal.innerHTML='<button type="button" id="close-mock">閉じる</button><h2 id="mock-modal-title"></h2><img id="mock-large" alt="">';document.body.append(modal);
$('#close-mock').onclick=()=>modal.close();modal.addEventListener('click',e=>{const r=modal.getBoundingClientRect();if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close();});
document.addEventListener('click',e=>{const t=e.target.closest('[data-mock]');if(!t)return;const k=t.dataset.mock,m=MOCKS[k];$('#mock-modal-title').textContent=(k==='current'?'':k+' ')+m.label;$('#mock-large').src=`images/mock/${k}.png`;$('#mock-large').alt=m.lines.join('');modal.showModal();});
$('#list-building').onchange=()=>render();
function render(){
 $('#color').value=color;document.body.classList.toggle('theme-mode',color==='theme');document.querySelectorAll('.theme-field').forEach(e=>e.hidden=!Object.values(plan().assignments).some(a=>a.theme));
 $('#plan').innerHTML=data.plans.map(p=>`<option value="${esc(p.id)}"${p.id===planId?' selected':''}>${esc(p.name)}</option>`).join('');$('#target').innerHTML=data.plans.map(p=>`<option value="${esc(p.id)}"${p.id===targetId?' selected':''}>${esc(p.name)}</option>`).join('');$('#compare-label').hidden=!compare;$('#delete-plan').disabled=planId==='current-2026';
 $('#comparison-title').textContent=compare?`基準：${plan().name} → 比較：${target().name}`:`${plan().name} / ${plan().year}年`;
 $('#plan-year').value=plan().year;$('#summary').textContent=`登録 ${data.places.length}か所 / この案で貼る ${data.places.filter(p=>assignment(p).enabled).length}枚 / 未配置 ${data.places.filter(p=>p.x==null).length}か所`;
 $('#update-banner').hidden=Date.parse(data.dataVersion)>=Date.parse(initial.dataVersion);
 $('#buildings').innerHTML=['全体図',...Object.keys(ANCHORS)].map(b=>`<button data-building="${b}" class="${view===b?'active':''}">${b}</button>`).join('');$('#floors').innerHTML=view==='全体図'?'':FLOORS[view].map(f=>`<button data-floor="${f}" class="${floor===f?'active':''}">${f}</button>`).join('');
 $('#map-title').textContent=view==='全体図'?'学内全体図':`${view} / ${floor}`;$('#map-image').src=imageFor(view,floor);$('#map-image').alt=$('#map-title').textContent;$('#markers').innerHTML=visible().filter(p=>p.x!=null).map(marker).join('')+(view==='全体図'?Object.entries(ANCHORS).map(([b,xy])=>cluster(b,xy)).join(''):'');legend();
 $('#hint').textContent=editing?'編集モード：場所を選んで図をクリックすると配置、ドラッグで移動できます。':'棟の丸で詳細へ、ピンで場所を選択します。';
 $('#unplaced').innerHTML=(view==='全体図'?data.places:visible()).filter(p=>p.x==null).map(p=>`<button data-pick="${p.id}">${esc(p.code+' '+p.name)}</button>`).join('')||'<p class="small muted">この図の未配置はありません。</p>';$('#add').disabled=!editing;
 const p=visible().find(x=>x.id===selected);$('#details').hidden=!p;$('#no-selection').hidden=!!p;$('#fields').disabled=!editing;$('#detail-compare').textContent=p&&compare?difference(p):'';renderBuildingList();renderMocks(p);
 if(p){const a=assignment(p),f=$('#details');$('#heading-kind').hidden=a.headline!=null;$('#headline-field').hidden=a.headline==null;f.elements.headline.value=a.headline??'';$('#selected-title').textContent=`${p.id} / ${p.code} / ${plan().name}`;for(const [k,values] of Object.entries({building:Object.keys(FLOORS),floor:FLOORS[p.building],heading:HEADINGS,nature:NATURES,status:STATUSES}))f.elements[k].innerHTML=options(values,p[k]??a[k]);for(const k of ['theme','secondTheme'])f.elements[k].innerHTML='<option value="">未指定</option>'+Object.entries(THEMES).map(([v,t])=>`<option value="${v}"${a[k]===v?' selected':''}>${t.name}・${t.card}</option>`).join('');for(const k of ['name','positionNote','code','order'])f.elements[k].value=p[k];for(const k of ['poster','date','memo'])f.elements[k].value=a[k];f.elements.enabled.checked=a.enabled;}
 $('#list-caption').textContent=$('#comparison-title').textContent;$('#rows').innerHTML=data.places.map(p=>{const a=assignment(p);return `<tr><td>${p.id}<br>${esc(p.code)}</td><td>${esc(p.building)}<br>${esc(p.floor)}</td><td><button data-pick="${p.id}">${esc(p.name)}</button>${p.x==null?'<br>未配置':''}</td><td>${a.enabled?'貼る':'貼らない'}</td><td>${esc(describe(a))}${themeInfo(a)}</td><td class="headline-text">${esc(headline(a))}</td><td>${plusMode()?(checks.done(p.id)?'貼った':'未'):`<select data-status="${p.id}" aria-label="${esc(p.code)}の状態">${options(STATUSES,a.status)}</select>`}</td><td>${esc(difference(p))}</td></tr>`;}).join('');
 const filterBuilding=$('#list-building').value;[...$('#rows').rows].forEach(row=>{row.hidden=!!filterBuilding&&row.cells[1].firstChild.textContent!==filterBuilding;});
 renderWork();renderQR();$('#base-url').value=data.settings.baseUrl;$('#version').textContent=`共有データの版：${data.dataVersion} / この編集の保存日時：${data.updatedAt}`;
}
function renderWork(){
 const plus=data.plans.find(p=>p.id==='bplus-2027'),ps=data.places.filter(p=>plus?.assignments[p.id]?.enabled).sort((a,b)=>a.order-b.order||a.id-b.id),done=ps.filter(p=>checks.done(p.id)).length;
 $('#work-plan').textContent='2027 案B+・採用';$('#progress').textContent=`貼った ${done} / ${ps.length}`;$('#work-progress').max=ps.length||1;$('#work-progress').value=done;
 $('#sync-state').textContent=checks.online?'接続中・全員で共有':'この端末だけ';$('#sync-message').textContent=checks.message;$('#sync-message').hidden=!checks.message;
 $('#upload-checks').hidden=!checks.online||!checks.pending;
 $('#work-rows').innerHTML=ps.filter(p=>!$('#unfinished-only').checked||!checks.done(p.id)).map(p=>{const done=checks.done(p.id),key='bplus-'+String(p.id).padStart(2,'0');return `<article class="work-row ${done?'is-done':''}"><button class="work-place" data-pick="${p.id}"><b>${p.id}. ${esc(p.name)}</b><span>${esc(p.building+' / '+p.floor)}</span></button><button class="work-image" data-mock="${key}" aria-label="${p.id}番のポスターを拡大"><img src="images/mock/${key}.png" alt="${p.id}番のポスター" width="620" height="877" loading="lazy"></button><button class="check-button ${undoId===p.id?'undo-confirm':''}" data-check="${p.id}" ${checks.busy(p.id)?'disabled':''} aria-pressed="${done}" aria-label="${p.id}番 ${undoId===p.id?'取り消す？':done?'貼った':'貼ったことを記録'}">${undoId===p.id?'取り消す？':done?'✓ 貼った':'✓'}</button></article>`;}).join('')||'<p>未完了の場所はありません。</p>';
}
$('#unfinished-only').onchange=()=>renderWork();
$('#upload-checks').onclick=()=>checks.upload();
function qrUrl(p){const u=new URL(data.settings.baseUrl);u.searchParams.set('src',`${plan().year}-${p.code}`);return u.href;}
function renderQR(){$('#qr-caption').textContent=`表2　${plan().name} の場所別 URL`;$('#qr-rows').innerHTML=data.places.filter(p=>assignment(p).enabled).map(p=>`<tr><td>${esc(p.code)}</td><td>${esc(p.name)}${themeInfo(assignment(p))}</td><td class="url">${esc(qrUrl(p))}</td><td><button data-copy="${p.id}">コピー</button></td></tr>`).join('');}
document.addEventListener('click',async e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.page)showPage(t.dataset.page);if(t.dataset.building)go(t.dataset.building);if(t.dataset.floor)go(view,t.dataset.floor);if(t.dataset.pick){const fromWork=!!t.closest('#work-rows');if(fromWork){planId='bplus-2027';compare=false;$('#compare').checked=false;}pick(+t.dataset.pick);if(fromWork)$('#map').scrollIntoView({block:'center'});}
 if(t.dataset.check){const id=Number(t.dataset.check);if(checks.done(id)&&undoId!==id){undoId=id;clearTimeout(undoTimer);undoTimer=setTimeout(()=>{undoId=null;renderWork();},5000);renderWork();}else{undoId=null;clearTimeout(undoTimer);checks.set(id,!checks.done(id));}}
 if(t.dataset.copy){const p=data.places.find(p=>p.id===+t.dataset.copy),url=qrUrl(p);try{await navigator.clipboard.writeText(url);notify('URL をコピーしました。');}catch(e){$('#copy-fallback-label').hidden=false;$('#copy-fallback').value=url;$('#copy-fallback').focus();$('#copy-fallback').select();if(document.execCommand('copy'))notify('URL をコピーしました。');else notify('選択された URL をコピーしてください。');}}
});
$('#plan').onchange=e=>{planId=e.target.value;color=Object.values(plan().assignments).some(a=>a.theme)?'theme':'plain';render();};$('#target').onchange=e=>{targetId=e.target.value;render();};$('#compare').onchange=e=>{compare=e.target.checked;render();};$('#color').onchange=e=>{color=e.target.value;render();};$('#edit').onchange=e=>{editing=e.target.checked;render();};
function transaction(fn){try{const next=clone(data);fn(next);data=validate(next);save();render();return true;}catch(e){notify(e.message);render();return false;}}
$('#plan-year').onchange=e=>transaction(d=>d.plans.find(p=>p.id===planId).year=Number(e.target.value));
$('#details').onsubmit=e=>e.preventDefault();$('#details').onchange=e=>{if(!editing)return;const k=e.target.name;if(!k)return;const value=e.target.type==='checkbox'?e.target.checked:e.target.value;transaction(d=>{const p=d.places.find(p=>p.id===selected),a=d.plans.find(x=>x.id===planId).assignments[selected];if(['building','floor','name','positionNote','code','order'].includes(k)){p[k]=k==='order'?Number(value):value;if(k==='building'){p.floor=FLOORS[value][0];p.x=p.y=null;view=ANCHORS[value]?value:'全体図';floor=p.floor;}if(k==='floor'){p.x=p.y=null;floor=value;}}else if(['theme','secondTheme'].includes(k)){if(value)a[k]=value;else delete a[k];}else a[k]=value;});};
$('#rows').onchange=e=>{if(e.target.dataset.status)transaction(d=>d.plans.find(p=>p.id===planId).assignments[e.target.dataset.status].status=e.target.value);};
$('#duplicate').onclick=()=>{const name=prompt('新しい案の名前',plan().name+' のコピー');if(!name?.trim())return;let id='plan-'+Date.now();if(transaction(d=>{d.plans.push({...clone(plan()),id,name:name.trim()});})) {planId=id;render();}};
$('#rename').onclick=()=>{const name=prompt('案の名前',plan().name);if(name?.trim())transaction(d=>d.plans.find(p=>p.id===planId).name=name.trim());};
$('#delete-plan').onclick=()=>{if(planId==='current-2026'||!confirm(`${plan().name} を削除しますか？`))return;const old=planId;planId='current-2026';targetId=planId;transaction(d=>d.plans=d.plans.filter(p=>p.id!==old));};
$('#add').onclick=()=>{if(!editing)return;const id=Math.max(0,...data.places.map(p=>p.id))+1,b=view==='全体図'?'講堂':view,f=view==='全体図'?'階不明':floor;transaction(d=>{d.places.push({id,building:b,floor:f,name:'新しい場所',positionNote:'',code:nextCode(b,new Set(d.places.map(p=>p.code))),order:Math.max(0,...d.places.map(p=>p.order))+1,x:null,y:null});d.plans.forEach(p=>p.assignments[id]=blank());});pick(id);};
$('#unplace').onclick=()=>{if(editing)transaction(d=>{const p=d.places.find(p=>p.id===selected);p.x=p.y=null;});};$('#delete-place').onclick=()=>{if(!editing||!confirm('この場所を全案から削除しますか？'))return;const id=selected;selected=null;transaction(d=>{d.places=d.places.filter(p=>p.id!==id);d.plans.forEach(p=>delete p.assignments[id]);});};
function coords(e){const r=$('#map').getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
$('#map').onclick=e=>{if(!editing||e.target.closest('button'))return;const p=visible().find(p=>p.id===selected);if(!p)return notify('この図の場所を先に選んでください。');Object.assign(p,coords(e));save();render();};
let drag=null,suppressPick=false;$('#map').onpointerdown=e=>{const pin=e.target.closest('[data-pick]');if(!editing||!pin)return;const p=data.places.find(p=>p.id===+pin.dataset.pick);drag={p,pin,x:p.x,y:p.y,moved:false,startX:e.clientX,startY:e.clientY};selected=p.id;pin.setPointerCapture(e.pointerId);};$('#map').onpointermove=e=>{if(!drag)return;if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<4)return;drag.moved=true;Object.assign(drag.p,coords(e));drag.pin.style.left=drag.p.x*100+'%';drag.pin.style.top=drag.p.y*100+'%';};$('#map').onpointerup=()=>{if(!drag)return;const moved=drag.moved;drag=null;if(moved){save();render();}};$('#map').onpointercancel=()=>{if(drag){drag.p.x=drag.x;drag.p.y=drag.y;drag=null;render();}};
function setZoom(){const v=$('#zoom').value;$('#map').style.width=v+'%';$('#zoom-value').textContent=v+'%';}$('#zoom').oninput=setZoom;
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportJSON(){download('poster-map.json',JSON.stringify(data,null,2),'application/json');}$('#export').onclick=exportJSON;
$('#export-js').onclick=()=>{const shared=clone(data);shared.dataVersion=shared.updatedAt=new Date().toISOString();download('shared.js','window.SHARED_DATA = '+JSON.stringify(shared,null,2)+';\n','text/javascript');};
$('#backup-update').onclick=()=>{exportJSON();$('#load-shared').disabled=false;};
function resetShared(){data=clone(initial);planId=data.plans.find(p=>p.id==='bplus-2027')?.id||data.plans[0].id;targetId=data.plans[1]?.id||planId;selected=null;compare=false;$('#compare').checked=false;save();render();}
$('#load-shared').onclick=()=>{if(!$('#load-shared').disabled&&confirm('書き出した JSON を保管しましたか？共有データへ切り替えます。'))resetShared();};$('#reset').onclick=()=>{if(confirm('このブラウザの編集を共有の初期データに戻しますか？必要な編集は先に JSON に書き出してください。'))resetShared();};
$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>5e6)throw Error('5MB以下にしてください。');let text=await f.text();text=text.replace(/^\uFEFF/,'').trim();if(text.startsWith('window.PLACEMENTS')||text.startsWith('window.SHARED_DATA')){const match=text.match(/^window\.(?:PLACEMENTS|SHARED_DATA)\s*=\s*([\s\S]*?);?\s*$/);if(!match)throw Error('JS の形式を確認してください。');text=match[1].replace(/;\s*$/,'');}const next=validate(JSON.parse(text));if(!confirm('現在の編集を読み込んだデータで置き換えますか？'))return;data=next;ensureAdopted();planId=data.plans.find(p=>p.id==='bplus-2027')?.id||data.plans[0].id;targetId=data.plans[1]?.id||planId;selected=null;save();render();notify('読み込みました。');}catch(err){notify('読み込めません：'+err.message);}finally{e.target.value='';}};
$('#save-url').onclick=()=>transaction(d=>d.settings.baseUrl=$('#base-url').value.trim());
$('#csv').onclick=()=>{const cell=v=>'"'+String(v).replace(/"/g,'""')+'"';const rows=[['案','年','ID','場所','URL','前期の色','後期の色'],...data.places.filter(p=>assignment(p).enabled).map(p=>[plan().name,plan().year,p.code,p.name,qrUrl(p),themeName(assignment(p).theme),themeName(assignment(p).secondTheme)])];download('qr-'+plan().year+'.csv','\uFEFF'+rows.map(r=>r.map(v=>cell(/^[=+\-@\t\r]/.test(String(v))?"'"+v:v)).join(',')).join('\r\n'),'text/csv;charset=utf-8');};
$('#notes').innerHTML=window.PLAN_NOTES;
function preparePrint(){const old=view,oldFloor=floor;let h=`<h1>${esc(plan().name)}</h1><p>${esc($('#comparison-title').textContent)}</p>`;const maps=[['全体図','階不明'],...Object.keys(ANCHORS).flatMap(b=>FLOORS[b].filter(f=>data.places.some(p=>p.building===b&&p.floor===f&&active(p))).map(f=>[b,f]))];for(const [b,f] of maps){view=b;floor=f;h+=`<section class="print-page"><h2>${esc(b+' / '+f)}</h2><div class="map"><img src="${imageFor(b,f)}" alt="${b}"><div class="print-markers">${visible().filter(p=>p.x!=null).map(marker).join('')}${b==='全体図'?Object.entries(ANCHORS).map(([b,xy])=>cluster(b,xy)).join(''):''}</div></div><p>未配置：${visible().filter(p=>p.x==null&&active(p)).map(p=>esc(p.name)).join('、')||'なし'}</p></section>`;}view=old;floor=oldFloor;const table=$('#page-list table').cloneNode(true);table.querySelectorAll('select').forEach(s=>s.replaceWith(document.createTextNode(s.value)));$('#print-pages').innerHTML=h+table.outerHTML;}
window.addEventListener('beforeprint',preparePrint);$('#print').onclick=async()=>{preparePrint();await Promise.all([...$('#print-pages img')].map(i=>i.decode().catch(()=>{})));window.print();};
render();checks.start(()=>render());if(boot)notify(boot);
