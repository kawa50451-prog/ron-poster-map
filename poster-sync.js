'use strict';
// Injectable transport: start({value, connection, error}), write(id, done).
window.PosterChecks = (() => {
 const KEY='ron-poster-checks-bplus-2027';
 let stored={cache:{},pending:{}};
 try { const s=JSON.parse(localStorage.getItem(KEY)); if(s&&s.cache&&s.pending)stored=s; } catch (_) {}
 let remote={},connected=false,ready=false,message='',adapter=null,listener=()=>{},loading=false;
 const sending=new Set();
 const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(stored));}catch(_){message='この端末に保存できません。';}};
 const emit=()=>listener();
 const online=()=>connected&&ready;
 const done=id=>online()?remote[id]?.done===true:(stored.pending[id]?.done??stored.cache[id]?.done)===true;
 function error(e){message=/permission.denied/i.test(e?.code||e?.message||'')?'共有の書き込みが拒否されました（設定待ち）':'共有に接続できません。この端末にだけ記録します';emit();}
 async function send(id,record){
  id=String(id);if(sending.has(id)||stored.pending[id]!==record)return;
  sending.add(id);emit();
  try { await adapter.write(id,record.done);if(stored.pending[id]===record)delete stored.pending[id];message='';persist();emit(); }
  catch(e){error(e);}
  finally{sending.delete(id);emit();}
 }
 function set(id,value){const record={done:value};stored.pending[id]=record;persist();emit();if(online())void send(id,record);}
 async function upload(){for(const [id,record] of Object.entries({...stored.pending})){if(!online())break;await send(id,record);}}
 function firebaseAdapter(){
  const app=firebase.initializeApp({apiKey:'AIzaSyDfiRIvRjGA4mgeXExQ071cf5_4REv0AcI',authDomain:'toshibousai-cardgame.firebaseapp.com',databaseURL:'https://toshibousai-cardgame-default-rtdb.asia-southeast1.firebasedatabase.app',projectId:'toshibousai-cardgame',storageBucket:'toshibousai-cardgame.firebasestorage.app',messagingSenderId:'144265392889',appId:'1:144265392889:web:869be684c5a16c81d62828'},'poster-map');
  const db=app.database(),root=db.ref('posterChecks/bplus-2027'),requests=new Set();
  return {start(callbacks){
   db.ref('.info/connected').on('value',s=>{const online=s.val()===true;if(!online)requests.forEach(c=>c.abort());callbacks.connection(online);});
   root.on('value',s=>callbacks.value(s.val()||{}),()=>{callbacks.connection(false);callbacks.error(Error('read unavailable'));});
  },async write(id,value){
   // REST deliberately avoids the SDK's automatic offline write queue.
   // Subscriptions still use the requested compat SDK; timestamps use its sentinel.
   if(!online()||!navigator.onLine)throw Error('offline');
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);requests.add(controller);
   try{
    const response=await fetch(`${root.toString()}/${encodeURIComponent(id)}.json`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({done:value,at:firebase.database.ServerValue.TIMESTAMP}),signal:controller.signal});
    if(!response.ok)throw {code:[401,403].includes(response.status)?'PERMISSION_DENIED':'NETWORK_ERROR'};
   }finally{clearTimeout(timer);requests.delete(controller);}
  }};
 }
 function load(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s);});}
 async function start(onChange){
  listener=onChange;if(loading||adapter)return;loading=true;emit();
  try {
   adapter=window.POSTER_SYNC_ADAPTER;
   if(!adapter){
    if(location.protocol==='file:'||!navigator.onLine)throw Error('offline');
    if(!window.firebase?.apps)await load('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
    if(!window.firebase?.database)await load('https://www.gstatic.com/firebasejs/9.23.0/firebase-database-compat.js');
    adapter=firebaseAdapter();
   }
   adapter.start({value(values){remote=values;ready=true;stored.cache=values;persist();emit();},connection(value){connected=value;if(value)message='';emit();},error});
  }catch(e){adapter=null;error(e);}finally{loading=false;}
 }
 window.addEventListener('online',()=>{if(!adapter)void start(listener);});
 window.addEventListener('offline',()=>{connected=false;emit();});
 return {start,set,upload,done,busy:id=>sending.has(String(id)),get online(){return online();},get pending(){return Object.keys(stored.pending).length;},get message(){return message||(!online()?'共有に接続できません。この端末にだけ記録します':'');}};
})();
