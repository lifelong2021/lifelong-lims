export function adjustments(app,db,admin){
 const columns=db.prepare('pragma table_info(registrations)').all();
 for(const key of ['refunded','credit_issued','credit_used'])if(!columns.some(c=>c.name===key))db.exec('alter table registrations add column '+key+' real not null default 0');
 const patient=db.prepare('select * from registrations where id=?');
 const balance=uid=>db.prepare("select coalesce(sum(case when kind='Credit' then paise when kind='Redeemed' then -paise else 0 end),0) n from lab_adjustments a join registrations r on a.visit=r.id where patient_uid=?").get(uid).n;
 const cents=x=>Math.round(Number(x)*100);
 app.get('/api/local/ledger/:id',admin,(req,res)=>{
  const r=patient.get(req.params.id);if(!r)return res.sendStatus(404);
  res.json({credit:balance(r.patient_uid)/100,net:r.net_amount,paid:r.paid_amount,due:r.due_amount,lines:db.prepare('select a.*,r.lab_no from lab_adjustments a join registrations r on a.visit=r.id where patient_uid=? order by a.id desc').all(r.patient_uid)});
 });
 app.post('/api/local/ledger/:id',admin,(req,res)=>{
  const {kind,amount,note,mode='Cash'}=req.body,n=cents(amount);
  if(!['Credit','Refund','Redeemed'].includes(kind)||!/^\d{1,7}(\.\d{1,2})?$/.test(amount)||!n||!note?.trim()||!['Cash','Online'].includes(mode))return res.status(400).json({error:'Check amount, reason and refund method.'});
  db.exec('BEGIN IMMEDIATE');
  try{
   const r=patient.get(req.params.id);
   if(!r)throw Error('Visit not found.');
   const refund=kind==='Refund'?n:0,credit=kind==='Credit'?n:0,redeem=kind==='Redeemed'?n:0;
   if(redeem>balance(r.patient_uid)||redeem>cents(r.due_amount))throw Error('Redeem only against outstanding dues and available patient credit.');
   if(refund+credit>cents(r.paid_amount)-cents(r.credit_used))throw Error('Adjustment exceeds the remaining payment.');
   const cash=cents(r.cash_paid)-(mode==='Cash'?refund:0),online=cents(r.online_paid)-(mode==='Online'?refund:0);
   if(cash<0||online<0)throw Error('Refund exceeds amount received by this payment method.');
   const paid=cents(r.paid_amount)+redeem-refund-credit,net=cents(r.net_amount)-credit-refund,due=net-paid;
   if(due<0||net<0)throw Error('Resolve invoice discrepancy before posting.');
   const staff=req.staffSession.username;
   const id=db.prepare('insert into lab_adjustments(visit,kind,paise,note,staff) values(?,?,?,?,?)').run(r.id,kind,n,note.trim(),staff).lastInsertRowid;
   db.prepare(`update registrations set cash_paid=?,online_paid=?,net_amount=?,paid_amount=?,due_amount=?,payment_status=?,refunded=round(refunded+?,2),credit_issued=round(credit_issued+?,2),credit_used=round(credit_used+?,2) where id=?`).run(cash/100,online/100,net/100,paid/100,due/100,due?(paid?'PARTIAL':'DUE'):'PAID',refund/100,credit/100,redeem/100,r.id);
   db.prepare(`insert into payments(registration_id,payment_date,payment_time,payment_type,payment_mode,cash_amount,online_amount,total_amount,reference_no,received_by,notes)
    values(?,date('now','+05:30'),time('now','+05:30'),?,?,?,?,?,?,?,?)`).run(r.id,kind.toUpperCase(),refund?mode:'Credit',mode==='Cash'?-refund/100:0,mode==='Online'?-refund/100:0,-refund/100,'ADJ-'+id,staff,kind+' Rs '+(n/100)+' · '+note.trim());
   db.exec('COMMIT');res.json({ok:true,id});
  }catch(e){db.exec('ROLLBACK');res.status(400).json({error:e.message})}
 });
 app.put('/api/registrations/:id',(req,res,next)=>{
  if(db.prepare('select 1 from lab_adjustments where visit=?').get(req.params.id))return res.status(409).json({error:'Invoice has adjustments. Its original orders and prices are locked.'});next();
 });
}