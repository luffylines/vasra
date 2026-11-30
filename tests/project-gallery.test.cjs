'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dist=path.join(__dirname,'../dist');
const backend=fs.readFileSync(path.join(__dirname,'../lib/handler.cjs'),'utf8');
const supabase=fs.readFileSync(path.join(__dirname,'../lib/supabase.cjs'),'utf8');
const publicApp=fs.readFileSync(path.join(dist,'app.js'),'utf8');
const editor=fs.readFileSync(path.join(dist,'account.js'),'utf8');
const html=fs.readFileSync(path.join(dist,'account.html'),'utf8');
const migration=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261016192000_gallery_preflight.sql'),'utf8');

test('new/edit project modal allows a maximum of twelve photos with previews and cover changes',()=>{
 assert.match(html,/id="editor-files"[^>]+multiple/);
 assert.match(editor,/editorPhotos\.length>12|files\.length\+editorPhotos\.length>12/);
 assert.match(editor,/file\.size>5242880/);
 assert.match(editor,/URL\.createObjectURL\(file\)/);
 assert.match(editor,/URL\.revokeObjectURL\(/);
 assert.match(editor,/data-photo-cover/);
 assert.match(editor,/data-photo-remove/);
 assert.match(editor,/image_ids:ids,image_id:ids\[0\]\|\|null/);
 assert.match(editor,/await saveProjectStage\(job,stage,job\.photos\.filter\(p=>p\.id\)\.map\(p=>p\.id\)\)/);
});
test('gallery is secured and is validated before project save',()=>{
 assert.match(supabase,/action\.startsWith\('gallery_'\)/);
 assert.match(backend,/gallery_verify/);
 assert.match(backend,/gallery_set/);
 assert(backend.indexOf('gallery_verify')<backend.indexOf("const project=await rpc('save_project',p)"));
 assert.match(backend,/gallery_image/);
 assert.match(backend,/ids\.length>12/);
 assert.match(migration,/i\.owner<>actor\.id/);
 assert.match(migration,/p\.published OR actor\.id IS NOT NULL/);
 assert.match(migration,/requested_count>8/);
 assert.match(migration,/RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER/);
 assert.match(migration,/NOT EXISTS\(SELECT 1 FROM vasra\.project_gallery/);
});
test('public projects display first photo only; details have the complete gallery',()=>{
 assert.match(publicApp,/const galleryIds=p=>/);
 assert.match(publicApp,/project-photo-badge/);
 assert.match(publicApp,/class=\"project-see-more\"/);
 assert.match(publicApp,/project-see-more-icon/);
 assert.match(publicApp,/function projectGallery\(p\)/);
 assert.match(publicApp,/project-gallery-thumbs/);
 assert.match(publicApp,/data-gallery-image/);
 assert.match(publicApp,/detail-cover-image/);
 assert.match(backend,/gallery_public/);
 assert.match(backend,/gallery_manage/);
});

test('Chairman can edit, with delete button gated to role and typed confirmation',()=>{
 assert.match(editor,/user\?\.role==='chairman'/);
 assert.match(editor,/data-delete/);
 assert.match(editor,/data-edit/);
 assert.match(editor,/pendingDeleteProject/);
 assert.match(editor,/delete-project-input/);
 assert.match(editor,/method:'DELETE'/);
 assert.match(html,/id="delete-project-dialog"/);
 assert.match(html,/id="delete-project-button"[^>]*disabled/);
 assert.match(backend,/user\(\['chairman'\]\)/);
 assert.match(backend,/project_delete/);
});
test('Project delete is blocked for monthly financial reports',()=>{
 const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261016194500_gallery_twelve_chairman_delete.sql'),'utf8');
 assert.match(sql,/actor\.role='chairman'|u\.role='chairman'/);
 assert.match(sql,/vasra\.monthly_updates/);
 assert.match(sql,/reason','monthly_reports'/);
 assert.match(sql,/'project_deleted'/);
 assert.match(sql,/version<>/);
 assert.match(sql,/position BETWEEN 0 AND 11/);
 assert.match(sql,/requested_count>12/);
});

test('project cover photo and title both open the same project detail dialog',()=>{
 assert.match(publicApp,/class="project-cover-trigger" data-id=/);
 assert.match(publicApp,/class="project-title-trigger" data-id=/);
 assert.match(publicApp,/const button=e\\.target\\.closest\\('\[data-id\]'\)/);
 const css=fs.readFileSync(path.join(dist,'portal.css'),'utf8');
 assert.match(css,/\\.project-cover-trigger/);
 assert.match(css,/\\.project-title-trigger/);
 assert.match(css,/focus-visible/);
});
