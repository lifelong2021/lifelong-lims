export function office(app,db,member,admin){
 db.exec(`CREATE TABLE IF NOT EXISTS office_contacts(id INTEGER PRIMARY KEY,kind TEXT,code TEXT,name TEXT,phone TEXT,UNIQUE(kind,code));
 CREATE TABLE IF NOT EXISTS staff_days(employee INTEGER REFERENCES office_contacts(id),day TEXT,status TEXT,staff TEXT,PRIMARY KEY(employee,day));
 CREATE TABLE IF NOT EXISTS payslips(id INTEGER PRIMARY KEY,employee INTEGER REFERENCES office_contacts(id),month TEXT,data TEXT,staff TEXT,created TEXT DEFAULT(datetime('now','+05:30')));
 CREATE TABLE IF NOT EXISTS supplier_entries(id INTEGER PRIMARY KEY,supplier INTEGER REFERENCES office_contacts(id),day TEXT,kind TEXT,reference TEXT,paise INTEGER,staff TEXT,UNIQUE(supplier,kind,reference));`);
 app.get('/api/desk/office',member,admin,(_,res)=>{
 const all=sql=>db.prepare(sql).all();
 const months=all(`with rows as (
 select substr(reg_date,1,7) month,round(net_amount*100) billed,0 received,0 extra,0 expense from registrations
 union all select substr(payment_date,1,7),0,round(total_amount*100),0,0 from payments
 union all select substr(entry_date,1,7),0,0,case when entry_type='INCOME' then round(amount*100) else 0 end,case when entry_type='EXPENSE' then round(amount*100) else 0 end from income_expenses)
 select month,sum(billed)/100.0 billed,sum(received)/100.0 received,sum(extra)/100.0 other_income,sum(expense)/100.0 expenses,sum(received+extra-expense)/100.0 cash_surplus from rows group by month order by month desc`);
 res.json({contacts:all('select * from office_contacts order by name'),months,
  days:all('select day,c.code,c.name,status,d.staff from staff_days d join office_contacts c on c.id=d.employee order by day desc,c.name'),
  slips:all('select id,month,created,data,staff from payslips order by id desc').map(r=>({...r,data:JSON.parse(r.data)})),
  ledger:all('select day,c.code,c.name,e.kind,reference,paise/100.0 amount,staff from supplier_entries e join office_contacts c on c.id=e.supplier order by day desc,e.id desc'),
  balances:all("select c.code,c.name,sum(case when e.kind='Invoice' then e.paise else -e.paise end)/100.0 outstanding from supplier_entries e join office_contacts c on e.supplier=c.id group by c.id order by c.name")});
 });
 app.post('/api/desk/office',member,admin,(req,res)=>{
 const b=req.body,staff=req.staff.username;
 const text=x=>String(x||'').trim().slice(0,120);
 const requireValue=(condition,message)=>{if(!condition)throw Error(message)};
 db.exec('BEGIN');
 try{
  const code=text(b.code).toUpperCase(),name=text(b.name);
  if(['Employee','Supplier'].includes(b.kind)){
   requireValue(code&&name,'Enter a code and name.');
   db.prepare('insert into office_contacts(kind,code,name,phone) values(?,?,?,?)').run(b.kind,code,name,text(b.phone));
  }else{
   const c=db.prepare('select * from office_contacts where id=?').get(+b.contact);
   requireValue(c&&c.kind===(b.kind==='Supplier ledger'?'Supplier':'Employee'),'Select a contact.');
   if(b.kind==='Payslip'){
    const data=b.data;
    requireValue(data.employee===c.name&&data.code===c.code&&/^\d{4}-(0[1-9]|1[012])$/.test(data.month)&&JSON.stringify(data).length<5000,'Select the matching employee and month.');
    db.prepare('insert into payslips(employee,month,data,staff) values(?,?,?,?)').run(c.id,data.month,JSON.stringify(data),staff);
   }else{
    requireValue(/^\d{4}-\d\d-\d\d$/.test(b.day)&&new Date(b.day).toISOString().slice(0,10)===b.day,'Check date.');
    if(b.kind==='Attendance'){
     requireValue(['Present','Absent','Leave','Half day','Holiday'].includes(b.status),'Select attendance.');
     db.prepare('insert into staff_days values(?,?,?,?) on conflict(employee,day) do update set status=excluded.status,staff=excluded.staff').run(c.id,b.day,b.status,staff);
    }else{
     const paise=Math.round(Number(b.amount)*100);
     requireValue(b.kind==='Supplier ledger'&&['Invoice','Payment'].includes(b.status)&&text(b.reference)&&Number.isSafeInteger(paise)&&paise>0,'Check reference and amount.');
     db.prepare('insert into supplier_entries(supplier,day,kind,reference,paise,staff) values(?,?,?,?,?,?)').run(c.id,b.day,b.status,text(b.reference),paise,staff);
    }
   }
  }
  db.prepare("insert into desk_log(kind,item,action,note,staff) values('System',?,?,?,?)").run(b.kind,b.status||'Created',code||String(b.contact),staff);
  db.exec('COMMIT');res.json({ok:true});
 }catch(e){db.exec('ROLLBACK');res.status(400).json({error:e.message.includes('UNIQUE')?'That code or reference already exists.':e.message})}
 });
}