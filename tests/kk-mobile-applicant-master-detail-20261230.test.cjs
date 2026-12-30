'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('Mobile applicant detail can close to a full-height list and reopen by selecting a member',()=>{
 const js=read('dist/kk-staff.js'),css=read('dist/kk-staff.css'),html=read('dist/account.html');
 assert.match(js,/if\(target\.hasAttribute\('data-close-member'\)\)\{[\s\S]*?selectedMemberId=null;[\s\S]*?classList\.add\('kk-no-selection'\)[\s\S]*?renderMemberDetail\(\)/);
 assert.match(js,/if\(target\.dataset\.openMember\)\{[\s\S]*?selectedMemberId=target\.dataset\.openMember;[\s\S]*?classList\.remove\('kk-no-selection'\)[\s\S]*?displayMembers\(\)/);
 assert.match(css,/\.kk-applications-layout\.kk-no-selection \.kk-applicant-detail\{display:none\}/);
 assert.match(css,/\.kk-applications-layout\.kk-no-selection \.kk-applicants-column\{[\s\S]*?max-height:none/);
 assert.match(css,/\.kk-child-actions button\{[\s\S]*?flex:1 1 0;min-width:0/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(html,/kk-staff\.css\?v=20261230-mobile-applicant-master-detail-v1/);
 assert.match(read('dist/sw.js'),/vasra-v72-mobile-applicant-master-detail-20261230/);
 assert.doesNotThrow(()=>new vm.Script(js));
});
