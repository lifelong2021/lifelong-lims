import {randomBytes} from 'node:crypto';
export function setupSessions(app,db,sanitize){
 const sessions=new Map();
 const getStaff=db.prepare('select * from staff_users where id=? and is_active=1');
 const sessionName=process.env.LIMS_LOCAL_LAB==='1'?'ll_lab_session':'ll_session';
 const getKey=req=>process.env.LIMS_LOCAL_LAB==='1'?/(?:^|;\s*)ll_lab_session=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]:/(?:^|;\s*)ll_session=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
 const clear=(req,res)=>{sessions.delete(getKey(req));res.clearCookie(sessionName,{httpOnly:true,secure:req.secure,sameSite:'strict',path:'/'})};
 function issue(req,res,user){
  sessions.delete(getKey(req));
  const key=randomBytes(32).toString('hex');
  sessions.set(key,{id:user.id,last:Date.now(),start:Date.now(),credential:user.password_hash});
  res.cookie(sessionName,key,{httpOnly:true,secure:req.secure,sameSite:'strict',path:'/'});
 }
 const budget=new Map();
 setInterval(()=>{for(const [key,v] of sessions)if(Date.now()-v.start>43200000)sessions.delete(key)},600000).unref();
 app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store');
  if(req.path==='/auth/login'){
   const now=Date.now(),id=req.ip;
   const attempts=(budget.get(id)||[]).filter(x=>now-x<60000);
   if(attempts.length>=10)return res.status(429).json({error:'Too many attempts. Wait one minute.'});
   attempts.push(now);budget.set(id,attempts);
   res.once('finish',()=>{if(res.statusCode===200)budget.delete(id)});return next()
  }
  if(req.path==='/auth/logout'&&req.method==='POST'){clear(req,res);return res.json({ok:true})}
  const key=getKey(req),session=sessions.get(key),user=session&&getStaff.get(session.id);
  const mins=Number(JSON.parse(db.prepare('select control_center_config from lab_settings where id=1').get()?.control_center_config||'{}').auto_logoff_minutes);
  if(!user||user.password_hash!==session.credential||Date.now()-session.start>43200000||(mins>0&&Date.now()-session.last>=mins*60000)){
   sessions.delete(key);
   if(req.path==='/auth/me')return res.json({user:null});
   return res.status(401).json({error:'Please sign in again.',expired:true})
  }
  if(req.method!=='GET'||req.path==='/auth/me')session.last=Date.now();
  const staff=sanitize(user);
  req.staffSession=staff;
  req.refreshSession=()=>issue(req,res,getStaff.get(user.id));
  if(req.path==='/auth/me')return res.json({user:staff});
  if(req.path==='/auth/activity')return res.json({ok:true});
  const allowed=p=>staff.role==='ADMIN'||staff.permissions[p];
  const write=req.method!=='GET';
  let permission=null;
  if(/^\/users\b/.test(req.path))permission='can_manage_users';
  else if(req.path==='/control-center'||req.path==='/backup/export')permission='can_control_center';
  else if(req.method==='DELETE'||req.path.endsWith('/wipe-report'))permission='can_delete_records';
  else if(write&&/^\/(settings|doctors|tests|parameters|outsource-labs)\b/.test(req.path))permission='can_edit_masters';
  else if(write&&(/^\/registrations(?:\/\d+)?$/.test(req.path)||req.path.endsWith('/collect-due')))permission='can_edit_billing';
  else if(write&&req.path.endsWith('/reports')&&(req.body.verify_all||req.body.tests?.some(t=>t.verify)))permission='can_verify_reports';
  else if(/^\/(accounts|income-expenses)\b/.test(req.path))permission='can_view_accounts';
  if(permission&&!allowed(permission))return res.status(403).json({error:'Your staff permissions do not allow this operation.'});
  next();
 });
 return {issue};
}
