// Only run this in the isolated training database. Existing visit snapshots stay intact.
export function practicePanels(db) {
  const counts='BLOOD COUNTS & INDICES', diff='DIFFERENTIAL LEUCOCYTES COUNT';
  const physical='PHYSICAL EXAMINATION', chemistry='CHEMICAL EXAMINATION', microscopy='MICROSCOPIC EXAMINATION';
  const lookup=db.prepare('SELECT id FROM tests WHERE code=?');
  const rows=db.prepare('SELECT * FROM test_parameters WHERE test_id=? ORDER BY sort_order,id');
  const section=db.prepare('UPDATE test_parameters SET section_name=? WHERE id=?');
  const add=db.prepare('INSERT INTO test_parameters(test_id,sort_order,section_name,name,input_type,options,unit,print_if_blank,default_value) VALUES(?,?,?,?,?,?,?,0,?)');
  const grade='Nil,Trace,+,++,+++,++++';
  for(const code of ['CBC','URINE']) {
    const test=lookup.get(code);
    if(!test)continue;
    const original=rows.all(test.id);
    const names=new Set(original.map(p=>p.name.toLowerCase()));
    let order=Math.max(0,...original.map(p=>p.sort_order));
    function field(group,name,type='text',options='',unit=''){
      if(names.has(name.toLowerCase()))return;
      add.run(test.id,++order,group,name,type,options,unit,'');
    }
    for(const p of original) {
      if(p.section_name || /^(remarks|advice|sample)$/i.test(p.name))continue;
      if(code==='CBC')section.run(/^(neutrophils|lymphocytes|eosinophils|monocytes|basophils|band cells)$/i.test(p.name)?diff:counts,p.id);
      else section.run(/^(colour|appearance|ph|specific gravity|quantity|deposit)$/i.test(p.name)?physical:p.method==='Microscopy'?microscopy:chemistry,p.id);
    }
    if(code==='CBC'){
      for(const [n,u] of [['RDW-CV','%'],['RDW-SD','fL'],['MPV','fL'],['PDW',''],['PCT','%'],['Reticulocytes','%']])field(counts,n,'number','',u);
      for(const name of ['Neutrophils','Lymphocytes','Eosinophils','Monocytes','Basophils'])
        field('ABSOLUTE COUNTS','Absolute '+name,'number','','cells/cu.mm');
      for(const name of ['Bleeding Time','Clotting Time']) field('BT & CT',name,'text','','min:sec');
      field('BLOOD GROUP','Blood Group');
      field('SMEAR STUDY','WBC Morphology');
      field('SMEAR STUDY','Smear Study');
      field(diff,'Band Cells','number','','%');
      for(const n of ['RBC','Platelet in Smear','Parasites','Remarks','Advice']) field('SMEAR STUDY',n);
      field('ESR','ESR 1st Hour','number','','mm');
      field('ESR','ESR 2nd Hour','number','','mm');
    } else {
      field(physical,'Quantity','number','','mL');
      field(physical,'Deposit');
      for(const n of ['Acetone','Bile salts','Bile pigments','Urobilinogen','Blood','Nitrite','Leukocyte esterase'])field(chemistry,n,'select',grade);
      for(const n of ['Crystals','Casts','Bacteria','Yeast','Mucus','Other findings'])field(microscopy,n);
      field('','Remarks'); field('','Advice');
    }
  }
}
