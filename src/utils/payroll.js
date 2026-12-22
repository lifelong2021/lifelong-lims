const units='Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
const tens='- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
function spell(n){
 if(n<20)return units[n];
 if(n<100)return tens[Math.floor(n/10)]+(n%10?' '+units[n%10]:'');
 for(const [v,name] of [[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand'],[100,'Hundred']]){
  if(n>=v)return spell(Math.floor(n/v))+' '+name+(n%v?' '+spell(n%v):'');
 }
}
export function words(paise){
 return 'Indian Rupee '+spell(Math.floor(paise/100))+(paise%100?' and '+spell(paise%100)+' Paise':'')+' Only';
}
export const money=p=>'₹'+(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export function calculate(d){
 const totals={};
 for(const key of ['basic','allowance','tax','pf']){
  const value=String(d[key]??'').trim()||'0';
  if(!/^\d{1,9}(?:\.\d{0,2})?$/.test(value))return {error:'Use non-negative amounts with up to two decimal places.'};
  const [whole,part='']=value.split('.');
  totals[key]=Number(whole)*100+Number(part.padEnd(2,'0'));
 }
 totals.gross=totals.basic+totals.allowance;
 totals.less=totals.tax+totals.pf;
 totals.net=totals.gross-totals.less;
 if(totals.net<0)return {error:'Deductions exceed gross earnings.'};
 return totals;
}
export function drawPayslip(canvas,d,logo){
 const p=calculate(d);
 const c=canvas.getContext('2d');
 const h=750*792/612;
 c.setTransform(canvas.width/750,0,0,canvas.height/h,0,0);
 c.fillStyle='white';c.fillRect(0,0,750,h);
 const grey='#636363',black='#060606',edge='#bec8dc',mint='#edfcf0';
 function font(size,bold){c.font=(bold?'700 ':'400 ')+size+'px "Segoe UI", Arial, sans-serif'}
 function text(str,x,y,size=12,color=black,bold=false,right=false,max=690){
  font(size,bold);c.fillStyle=color;c.textAlign=right?'right':'left';c.fillText(String(str??''),x,y,max);
 }
 function rule(x,y,end,dots=false){
  c.beginPath();c.setLineDash(dots?[2,1.5]:[]);c.moveTo(x,y);c.lineTo(end,y);c.strokeStyle=edge;c.lineWidth=.85;c.stroke();c.setLineDash([]);
 }
 function box(x,y,w,height,fill){
  c.save();c.beginPath();c.roundRect(x,y,w,height,9);c.clip();fill();c.restore();
  c.beginPath();c.roundRect(x,y,w,height,9);c.strokeStyle=edge;c.lineWidth=.85;c.stroke();
 }
 const month=d.month?new Date(d.month+'-01T12:00:00').toLocaleString('en-IN',{month:'long',year:'numeric'}):'';
 if(logo){const ratio=Math.min(50/logo.width,47/logo.height);const w=logo.width*ratio,hh=logo.height*ratio;c.drawImage(logo,78-w/2,60-hh/2,w,hh)}
 const left=logo?121:43;
 text(d.lab,left,52,18.5,'#333333',true,false,540-left);
 font(12);const lines=[''];
 for(const word of d.address.trim().split(/\s+/)){
  const line=lines.length-1,add=(lines[line]+' '+word).trim();
  if(lines[line]&&lines.length<2&&c.measureText(add).width>490-left)lines.push(word);else lines[line]=add;
 }
 lines.forEach((s,i)=>text(s,left,69+i*14,12,grey,false,false,550-left));
 text('Payslip For the Month',709,53,12,grey,false,true);text(month,709,72,15,black,true,true);rule(34,104,716);
 text('EMPLOYEE SUMMARY',43,133,11.5,grey,true);
 function item(label,v,x,colon,y,width){
  text(label,x,y,12,grey);text(':',colon,y);text(v,colon+9,y,12,black,false,false,width);
 }
 [['Employee Name',d.employee],['Employee ID',d.code],['Pay Period',month],['Pay Date',d.date.split('-').reverse().join('/')]].forEach(([k,v],i)=>item(k,v,43,182,156+i*26.5,261));
 box(464,119,251,151,()=>{
  c.fillStyle=mint;c.fillRect(464,119,251,80);
  c.fillStyle='#42d957';c.fillRect(483,138,2.6,43);
  text(money(p.net),495,160,23.5,black,false,false,206);text('Total Net Pay',495,187,12,'#54825c');
  rule(483,199,696,true);item('Paid Days',d.paid,484,606,227,90);item('LOP Days',d.lop,484,606,251,90);
 });
 rule(34,287,716,true);
 item('Bank Acc Number',d.account,45,181,315,201);item('UPI Ref. Number',d.upi,45,181,339,201);
 item('Bank IFSC Code',d.ifsc,408,527,315,174);item('Mode of Payment',d.mode,408,527,339,174);
 box(31.5,382,686.5,133,()=>{
  c.fillStyle='#f8f8fa';c.fillRect(31,482,688,34);
  function col(x,end,title,entries){
    text(title,x,406,11.4,'#333333',true);text('AMOUNT',end,406,11.4,'#333333',true,true);
    rule(x,419,end,true);
    entries.forEach(([label,value],i)=>{
      text(label,x,438+31.5*i,11.6,i===2?'#333333':black,i===2);
      text(money(value),end,438+31.5*i,11.6,black,true,true,151);
    });
  }
  col(45,361,'EARNINGS',[['Basic',p.basic],['Allowance',p.allowance],['Gross Earnings',p.gross]]);
  col(388,704,'DEDUCTIONS',[['Income Tax',p.tax],['Provident Fund',p.pf],['Total Deductions',p.less]]);
 });
 box(31.5,542,686.5,48.5,()=>{
  c.fillStyle=mint;c.fillRect(614,542,105,49);
  text('TOTAL NET PAYABLE',45,563,11.6,black,true);text('Gross Earnings - Total Deductions',45,578,11.5,grey);
  text(money(p.net),698,570,12.5,black,true,true,78);
 });
 const sentence=words(p.net);
 font(11.6);const length=Math.min(c.measureText(sentence).width,552);
 text('Amount In Words :',703-length,623,11.6,grey,false,true);
 text(sentence,706,623,11.6,black,false,true,552);rule(34,640,716);
 font(9.5);const footer='-- This is a system-generated document. --';text(footer,(750-c.measureText(footer).width)/2,681,9.5,grey);
}
