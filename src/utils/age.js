export function ageAt(dob,date){
 const birth=new Date(dob+'T00:00Z'),visit=new Date(date+'T00:00Z');
 if(!Number.isFinite(visit-birth)||visit<birth||birth.toISOString().slice(0,10)!==dob)return null;
 const months=(visit.getUTCFullYear()-birth.getUTCFullYear())*12+visit.getUTCMonth()-birth.getUTCMonth()-Number(visit.getUTCDate()<birth.getUTCDate());
 if(months>=12)return {age:Math.floor(months/12),age_unit:'Years'};
 if(months>0)return {age:months,age_unit:'Months'};
 return {age:(visit-birth)/86400000,age_unit:'Days'};
}