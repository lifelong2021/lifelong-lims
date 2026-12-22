// One-time, opt-in alignment of blank practice templates. Never access the clinical database.
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('../server/practice.sqlite',import.meta.url));
if(!existsSync(file))throw Error('No practice catalogue');
const db=new DatabaseSync(file);
db.exec('PRAGMA busy_timeout=5000');
const apply=process.argv.includes('--apply');
if(apply){
 const folder=new URL('../local-backups/',import.meta.url);
 mkdirSync(folder,{recursive:true});
 const dest=fileURLToPath(new URL('before-ranges-'+Date.now()+'.sqlite',folder));
 await backup(db,dest);
 const copy=new DatabaseSync(dest,{readOnly:true});
 if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup failed');
 copy.close();
}
const fields=['male_min','male_max','female_min','female_max','child_min','child_max','male_range_text','female_range_text','normal_text','neonate_ranges'];
const blank=x=>x==null||['','[]'].includes(String(x).trim());
const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
const unit=x=>String(x||'').trim().replace(/μ/g,'µ');
const configured=p=>fields.some(f=>!blank(p[f]));
db.exec('BEGIN IMMEDIATE');
try{
 const rows=db.prepare("select p.*,t.code,t.name test,t.sample_type from test_parameters p join tests t on t.id=p.test_id where t.is_active=1 and p.input_type='number'").all();
 const sources=rows.filter(p=>configured(p)&&!p.help_notes?.startsWith('Practice entry')&&['CBC','TFT','KFT','LFT','LIPID','HBA1C','FBS','PPBS','ESR','VITD','VITB12','CRP'].includes(p.code));
 const update=db.prepare('update test_parameters set '+[...fields,'unit','method','help_notes'].map(f=>f+'=?').join(',')+' where id=?');
 let changed=0,missing=0;const groups={};
 for(const p of rows){
   if(configured(p))continue;
   missing++;
   if(!p.help_notes?.startsWith('Practice entry')||/^(control|patient|isi|p\. ratio)$/i.test(p.name)||/dry chemistry|glucose \(fbs\/ppbs\/rbs\)|urine|fluid|csf|pregnan|cord blood|neonat/i.test(p.test))continue;
   const options=sources.filter(s=>{
     if(norm(s.name)!==norm(p.name)||s.test_id===p.test_id||(!blank(p.method)&&norm(p.method)!==norm(s.method))||(!blank(p.unit)&&unit(s.unit)!==unit(p.unit)))return false;
     const specimen=norm(p.sample_type);
     if(!specimen||['multiple','multiple tubes','edta & serum'].includes(specimen))return true;
     if(s.code==='KFT')return specimen==='serum';
     if(s.code==='LFT')return ['serum','serum & citrate','serum & citrate plasma'].includes(specimen);
     return specimen===norm(s.sample_type);
   });
   if(options.length!==1)continue;
   const s=options[0];
   // Keep existing visits as snapshots. F8 allows an explicit update of an open draft.
   update.run(...fields.map(f=>s[f]),p.unit||s.unit,p.method||s.method,p.help_notes+' Source panel '+s.code+'.',p.id);
   changed++;groups[s.code]=(groups[s.code]||0)+1;
 }
 console.log({apply,numeric:rows.length,changed,remaining:missing-changed,groups});
 db.exec(apply?'COMMIT':'ROLLBACK');
}catch(e){db.exec('ROLLBACK');throw e}finally{db.close()}
