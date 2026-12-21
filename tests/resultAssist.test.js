import test from 'node:test';
import assert from 'node:assert/strict';
import { plateletSuggestion, lipidEstimate } from '../src/utils/resultAssist.js';
test('total lipid needs two numeric mg/dL inputs but no HDL',()=>{
  const rows=['Cholesterol','S. Triglycerides','Total Lipid'].map((parameter_name,i)=>({parameter_name,unit:'mg/dL',result_value:['180','120',''][i]}));
  assert.equal(lipidEstimate(rows,0).value,'590.90');
  rows[1].result_value='';
  assert.equal(lipidEstimate(rows,1).value,'');
  rows[1].result_value='120';
  rows[0].unit='mmol/L';
  assert.equal(lipidEstimate(rows,1).value,'');
  rows[2].method='Direct';
  assert.equal(lipidEstimate(rows,0),undefined);
});
test('count suggestions require a range, respect boundaries and do not fill the smear',()=>{
  const r={unit:'lakhs/µL',male_min:1.5,male_max:4.5};
  for(const [result_value,expected] of [['',''],['1','DIMINISHED'],['1.5','ADEQUATE'],['4.5','ADEQUATE'],['6','INCREASED']])
    assert.equal(plateletSuggestion({...r,result_value},'Male',32,'Years'),expected);
  assert.equal(plateletSuggestion({...r,result_value:'2'},'Male',1,'Years'),'');
});