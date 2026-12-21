import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,readdirSync,realpathSync,copyFileSync,constants,unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname,resolve} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {createInterface} from 'node:readline/promises';

function check(db) {
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok') throw Error('Database check failed.');
  for(const table of ['lab_settings','registrations','test_parameters','report_results'])
    db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get();
}

export async function copyPractice(from,to) {
  if(existsSync(to)||existsSync(to+'-wal')||existsSync(to+'-shm')) throw Error('Destination already contains practice data. Use a fresh extraction.');
  const temp=to+'.'+randomUUID()+'.tmp';
  const source=new DatabaseSync(from,{readOnly:true});
  try {
    check(source);
    await backup(source,temp);
    const copy=new DatabaseSync(temp,{readOnly:true});
    try {check(copy);} finally {copy.close();}
    copyFileSync(temp,to,constants.COPYFILE_EXCL);
  } finally {
    source.close();
    for(const suffix of ['','-shm','-wal']) if(existsSync(temp+suffix)) unlinkSync(temp+suffix);
  }
}

async function main(){
  const root=realpathSync(join(dirname(fileURLToPath(import.meta.url)),'..'));
  const dest=join(root,'server','practice.sqlite');
  if(existsSync(dest)) throw Error('This folder already has a database. Start it with Start-Practice.cmd or extract a fresh copy.');
  await new Promise((ok,fail)=>{
    const server=createServer();
    server.once('error',()=>fail(Error('Close the existing practice server on port 43127 first.')));
    server.listen(43127,'127.0.0.1',()=>server.close(ok));
  });
  const found=new Set();
  function inspect(folder) {
    const db=join(folder,'server','practice.sqlite');
    if(existsSync(db) && existsSync(join(folder,'Start-Practice.cmd'))) found.add(realpathSync(db));
  }
  if(process.argv[2]) inspect(resolve(process.argv[2]));
  else for(const parent of new Set([dirname(root),join(homedir(),'Downloads')])) {
    if(!existsSync(parent)) continue;
    for(const d of readdirSync(parent,{withFileTypes:true})) {
      if(!d.isDirectory() || !/^lifelong-lims/i.test(d.name)) continue;
      const folder=join(parent,d.name);
      inspect(folder);
      for(const sub of readdirSync(folder,{withFileTypes:true}))
        if(sub.isDirectory() && /^lifelong-lims/i.test(sub.name)) inspect(join(folder,sub.name));
    }
  }
  if(!found.size) throw Error('Drag your previous Lifelong LIMS folder onto Update-Practice.cmd to locate its practice database.');
  const choices=[...found];
  let source=choices[0];
  if(choices.length>1){
    choices.forEach((file,i)=>console.log(i+1,file));
    const prompt=createInterface({input:process.stdin,output:process.stdout});
    try {source=choices[Number(await prompt.question('Select the previous installation number: '))-1];}
    finally {prompt.close();}
    if(!source) throw Error('No installation selected.');
  }
  console.log('Copying existing practice database from',source);
  await copyPractice(source,dest);
  console.log('Practice database verified. The previous folder is unchanged. Use Start-Practice.cmd in this new folder next time.');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  main().catch(err=>{console.error(err.message);process.exitCode=1;});
