export function mobile(value){
 const raw=String(value??'').trim();
 if(!/^\+?[0-9 ().-]+$/.test(raw))return '';
 const digits=raw.replace(/\D/g,'').replace(/^(?:0091|91|0)(?=\d{10}$)/,'');
 return /^[6-9]\d{9}$/.test(digits)?'91'+digits:'';
}
