import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import path from 'node:path';
const run=promisify(execFile);
let active=false;
export async function scan(){
 if(active)throw Error('Scanner is busy.');
 if(process.platform!=='win32')throw Error('This scanner requires Windows.');
 const exe=[path.join(process.env.ProgramFiles||'C:/Program Files','PowerShell','7','pwsh.exe'),path.join(process.env.USERPROFILE||'','.cache','codex-runtimes','codex-primary-runtime','dependencies','native','powershell','pwsh.exe')].find(existsSync);
 if(!exe)throw Error('PowerShell 7 required for WIA scanning.');
 active=true;
 try{
 const {stdout}=await run(exe,['-NoLogo','-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('./scan.ps1',import.meta.url))],{windowsHide:true,timeout:120000,maxBuffer:15*1024*1024});
 const buffer=Buffer.from(stdout.trim(),'base64');
 if(buffer[0]!==255||buffer[1]!==216||buffer.length>10485760)throw Error();
 return buffer.toString('base64');
 }catch{throw Error('Scan failed. Check scanner connection and close other scanning software.')}finally{active=false}
}
