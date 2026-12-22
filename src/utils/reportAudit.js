export const signed=r=>['VERIFIED','APPROVED'].includes(r.Status);
const norm=v=>String(v??'').trim().toLowerCase();
const empty=v=>['','[]'].includes(norm(v));
export function audit(parameters){
 const numeric=parameters.filter(p=>p.input_type==='number');
 const fields=['male_min','male_max','female_min','female_max','child_min','child_max','normal_text','male_range_text','female_range_text','neonate_ranges'];
 const configured=p=>fields.some(k=>!empty(p[k]));
 return numeric.map(p=>{
  const issues=[];
  if(!configured(p))issues.push('No interval');
  if(empty(p.unit))issues.push('Check unit');
  if(empty(p.method))issues.push('Check method');
  for(const key of ['male','female','child','critical']){
   const min=p[key+(key==='critical'?'_low':'_min')],max=p[key+(key==='critical'?'_high':'_max')];
   if(!empty(min)&&!empty(max)&&Number(min)>Number(max))issues.push(key+' reversed');
  }
  const same=numeric.filter(s=>s.test_id!==p.test_id&&norm(s.name)===norm(p.name)&&configured(s)&&norm(s.unit)===norm(p.unit));
  if(configured(p)&&same.some(s=>fields.some(k=>norm(s[k])!==norm(p[k]))))issues.push('Compare panel definitions');
  if(!empty(p.neonate_ranges)){
   try{const stages=JSON.parse(p.neonate_ranges);if(!Array.isArray(stages)||stages.some((s,i)=>!(s.max_days>0)||(i&&+s.max_days<=+stages[i-1].max_days)||(!empty(s.min)&&!empty(s.max)&&+s.min>+s.max)))throw Error()}catch{issues.push('Check neonatal stages')}
  }
  const describe=k=>p[k+'_range_text']||[p[k+'_min'],p[k+'_max']].map(x=>empty(x)?'—':x).join(' to ');
  return {Code:p.test_code,Test:p.test_name,Parameter:p.name,Unit:p.unit,Method:p.method,AdultM:describe('male'),AdultF:describe('female'),Child:describe('child'),Text:p.normal_text,Review:issues.join(' · ')||'Check against SOP',Compare:[...new Set(same.map(s=>s.test_code))].join(', ')};
 });
}
export function summary(rows,monthly=false){
 const groups=new Map();
 for(const r of rows){
  if(!signed(r)||!r.Parameter||!r.Test||!(/antibiogram|susceptibility|culture|antibiotic sensitivity/i.test(r.Test)))continue;
  const value=norm(r.Result).toUpperCase();
  if(!['S','I','R'].includes(value))continue;
  const group=[monthly?r.Day.slice(0,7):'All',r.Test,r.Sample||'',r.Parameter];
  const k=JSON.stringify(group);
  const g=groups.get(k)||{Period:group[0],Test:group[1],Sample:group[2],Parameter:group[3],N:0,S:0,I:0,R:0};
  g[value]++;g.N++;groups.set(k,g);
 }
 return [...groups.values()].map(g=>({...g,...Object.fromEntries(['S','I','R'].map(k=>[k+' %',(g[k]*100/g.N).toFixed(1)]))}));
}
export function numericVisits(data){
 return data.filter(r=>signed(r)&&r.Parameter&&/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(r.Result??'').trim())&&Number.isFinite(+r.Result)).sort((a,b)=>a.Day.localeCompare(b.Day)||a.Lab.localeCompare(b.Lab,undefined,{numeric:true}));
}
