'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const panel=$('panel-sk-minutes');if(!panel)return;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let records=[],busy=false,preview=[];
 const message=(text,error=false)=>{const el=$('skminutes-message');el.textContent=text||'';el.dataset.kind=error?'error':'success';if(text)window.showVasraToast?.(text,error?'error':'success');};
 const validDriveUrl=value=>{
  try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='drive.google.com'&&!u.username&&!u.password&&
   (/^\\/file\\/d\\/[A-Za-z0-9_-]+/.test(u.pathname)||(u.pathname==='/open'&&/^[A-Za-z0-9_-]+$/.test(u.searchParams.get('id')||'')));}
  catch{return false;}
 };
 const form=$('skminutes-form');
 const reset=()=>{form.reset();form.elements.id.value='';form.elements.year.value='2026';$('skminutes-form-heading').textContent='Add Meeting / Resolution';$('skminutes-save').textContent='Save Document';};
 const load=async()=>{
  try{const data=await api('./api/sk-meeting-documents/manage');if(data?.ok!==true||!Array.isArray(data.documents))throw Error('Invalid server response');records=data.documents;render();}
  catch(e){message('Hindi ma-load ang records: '+e.message,true);}
 };
 const render=()=>{
  const y=$('skminutes-filter-year').value,t=$('skminutes-filter-type').value,s=$('skminutes-filter-status').value,q=$('skminutes-search').value.trim().toLowerCase();
  const list=records.filter(r=>(y==='all'||String(r.year)===y)&&(t==='all'||r.type===t)&&(s==='all'||(s==='published')===!!r.published)&&(!q||(r.title+' '+r.description).toLowerCase().includes(q)));
  $('skminutes-record-list').innerHTML=list.length?list.map(r=>'<article class="skminutes-row"><div class="skminutes-row-main"><div class="skminutes-row-meta"><span>'+esc(r.year)+'</span><span>'+ (r.type==='minutes'?'Minutes of the Meetings':'SK Resolutions')+'</span><b class="'+(r.published?'is-published':'is-draft')+'">'+(r.published?'Published':'Draft')+'</b></div><h4>'+esc(r.title)+'</h4><p>'+esc(r.description||'No description added.')+'</p><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">Open PDF ↗</a></div><div class="skminutes-row-actions"><button type="button" data-edit="'+esc(r.id)+'">Edit</button><button type="button" data-publish="'+esc(r.id)+'">'+(r.published?'Unpublish':'Publish')+'</button><button type="button" data-delete="'+esc(r.id)+'" class="danger">Delete</button></div></article>').join(''):'<p class="skminutes-empty">Walang document na tumutugma sa filters.</p>';
 };
 ['skminutes-filter-year','skminutes-filter-type','skminutes-filter-status'].forEach(id=>$(id).addEventListener('change',render));
 $('skminutes-search').addEventListener('input',render);
 $('skminutes-refresh').addEventListener('click',load);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!form.reportValidity())return;
  const d=Object.fromEntries(new FormData(form)),payload={id:d.id||null,type:d.type,year:Number(d.year),title:d.title.trim(),description:d.description.trim(),url:d.url.trim(),published:form.elements.published.checked};
  if(!validDriveUrl(payload.url)){message('Google Drive PDF file link ang kailangan. Hindi folder link.',true);return;}
  if(payload.published&&!confirm('I-publish ang document na ito sa public SKVASRA website? Siguraduhing Anyone with the link – Viewer ang PDF.'))return;
  busy=true;$('skminutes-save').disabled=true;
  try{const out=await api('./api/sk-meeting-documents/manage',{method:'POST',body:JSON.stringify(payload)});if(out?.ok!==true)throw Error('Hindi nakumpirma ang save.');reset();await load();message(payload.published?'Nai-save at na-publish ang document.':'Nai-save bilang draft.');}
  catch(err){message('Hindi na-save: '+err.message,true);}
  finally{busy=false;$('skminutes-save').disabled=false;}
 });
 $('skminutes-clear').addEventListener('click',e=>{e.preventDefault();reset();});
 $('skminutes-record-list').addEventListener('click',async e=>{
  const edit=e.target.closest('[data-edit]'),pub=e.target.closest('[data-publish]'),del=e.target.closest('[data-delete]');
  const id=edit?.dataset.edit||pub?.dataset.publish||del?.dataset.delete,r=records.find(x=>x.id===id);if(!r||busy)return;
  if(edit){for(const k of ['id','type','year','title','description','url'])form.elements[k].value=String(r[k]??'');form.elements.published.checked=!!r.published;$('skminutes-form-heading').textContent='Edit Meeting / Resolution';$('skminutes-save').textContent='Save Changes';form.scrollIntoView({behavior:'smooth',block:'start'});return;}
  if(pub){const next=!r.published;if(next&&!confirm('I-publish ang '+r.title+'? Verify the Drive sharing permission first.'))return;busy=true;pub.disabled=true;try{await api('./api/sk-meeting-documents/manage',{method:'POST',body:JSON.stringify({...r,published:next})});await load();message(next?'Document published.':'Document unpublished.');}catch(err){message(err.message,true);}finally{busy=false;}return;}
  if(del){if(!confirm('Permanenteng tanggalin ang record na '+r.title+'? Hindi mabubura ang original PDF sa Google Drive.'))return;busy=true;del.disabled=true;try{const response=await api('./api/sk-meeting-documents/'+encodeURIComponent(r.id),{method:'DELETE'});if(response?.ok!==true)throw Error('Delete not confirmed.');await load();message('Record deleted. Nanatili ang original file sa Google Drive.');}catch(err){message(err.message,true);}finally{busy=false;}}
 });
 const toggle=$('skminutes-import-panel'),toggleBtn=$('skminutes-sync-toggle');
 toggleBtn.addEventListener('click',()=>{toggle.hidden=!toggle.hidden;toggleBtn.setAttribute('aria-expanded',String(!toggle.hidden));});
 const parseRows=()=>{
  const lines=$('skminutes-import-paste').value.replace(/^\\uFEFF/,'').split(/\\r?\\n/).filter(x=>x.trim());
  const rows=[],errors=[];
  lines.forEach((line,i)=>{const cells=line.split('\\t').map(x=>x.trim());if(/^type$/i.test(cells[0]))return;
   const [type,year,title,description,url]=cells;
   if(!['minutes','resolution'].includes(type)||!/^20\\d{2}$/.test(year||'')||!title||title.length<3||title.length>180||description.length>1200||!validDriveUrl(url||'')){errors.push('Row '+(i+1)+': check type (minutes/resolution), year, title, description and Drive file URL.');return;}
   rows.push({type,year:Number(year),title,description,url,published:false});
  });
  if(rows.length>150)errors.push('Maximum 150 rows per import batch.');
  preview=errors.length?[]:rows;
  $('skminutes-import').disabled=!preview.length;
  $('skminutes-import-preview').innerHTML='<p><strong>'+rows.length+' valid row(s)</strong> · '+errors.length+' issue(s). All imported as drafts.</p>'+(errors.length?'<ul>'+errors.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'');
 };
 $('skminutes-preview').addEventListener('click',parseRows);
 $('skminutes-import-paste').addEventListener('input',()=>{preview=[];$('skminutes-import').disabled=true;$('skminutes-import-preview').textContent='Preview rows again after editing.';});
 $('skminutes-import').addEventListener('click',async()=>{
  if(busy||!preview.length||!confirm('Import '+preview.length+' Google Drive records as unpublished drafts?'))return;
  busy=true;$('skminutes-import').disabled=true;
  try{const out=await api('./api/sk-meeting-documents/import',{method:'POST',body:JSON.stringify({rows:preview})});if(out?.ok!==true)throw Error('Import was not confirmed.');$('skminutes-import-preview').textContent=out.saved+' imported · '+out.duplicates+' duplicates skipped · '+out.failed+' failed. Review the drafts before publishing.';$('skminutes-import-paste').value='';preview=[];await load();message(out.saved+' records imported as drafts.');}
  catch(err){message('Import failed: '+err.message,true);}
  finally{busy=false;}
 });
 reset();load();window.loadSKMinutesAdmin=load;
})();