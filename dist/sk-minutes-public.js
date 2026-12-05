'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let docs=[],year='all';
 const date=v=>{if(!v)return '';const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleDateString('en-PH',{year:'numeric',month:'short',day:'numeric',timeZone:'Asia/Manila'}):'';};
 const render=()=>{
  const chosen=docs.filter(d=>year==='all'||String(d.year)===year);
  for(const [type,id] of [['minutes','minutes-list'],['resolution','resolutions-list']]){
   const rows=chosen.filter(d=>d.type===type);
   $(id).innerHTML=rows.length?rows.map(d=>'<article class="minutes-doc-row"><div><small>'+esc(d.year)+' · '+(type==='minutes'?'MINUTES OF THE MEETINGS':'SK RESOLUTION')+(d.published_at?' · '+esc(date(d.published_at)):'')+'</small><h3>'+esc(d.title)+'</h3>'+(d.description?'<p>'+esc(d.description)+'</p>':'')+'</div><a class="minutes-doc-open" href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer">View PDF ↗</a></article>').join(''):'<p class="minutes-no-records">Wala pang published '+(type==='minutes'?'meeting minutes':'SK resolutions')+(year==='all'?'':' para sa '+year)+'.</p>';
  }
 };
 $('minutes-year-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-year]');if(!b)return;year=b.dataset.year;$('minutes-year-tabs').querySelectorAll('[data-year]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();});
 fetch('./api/sk-meeting-documents',{headers:{Accept:'application/json'},cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok||d?.ok!==true||!Array.isArray(d.documents))throw Error('Unable to load official records');docs=d.documents;render();}).catch(()=>{for(const id of ['minutes-list','resolutions-list'])$(id).innerHTML='<p class="minutes-no-records">Hindi ma-load ang mga dokumento sa ngayon. Pakisubukan muli mamaya.</p>';});
})();