function field(value, required = true) {
  if (typeof value !== 'string' || value.length > 250 || (required && !value.trim())) throw new Error('Check missing or oversized fields.');
  return value.trim().replace(/\s+/g,' ');
}

export function importMasters(db, kind, rows) {
  if (!['tests','doctors'].includes(kind) || !Array.isArray(rows) || rows.length !== (kind === 'tests' ? 429 : 78))
    throw new Error('Check list type and row count.');
  const doctor = db.prepare('INSERT INTO doctors(name) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM doctors WHERE name=? COLLATE NOCASE)');
  const test = db.prepare('INSERT INTO tests(code,name,sample_type,department,price,notes) VALUES(?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING');
  let added=0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [index,row] of rows.entries()) {
      const name=field(row.name);
      if (kind==='doctors') added+=doctor.run(name,name).changes;
      else {
        if (row.serial!==index+1 || !/^\d+(\.\d{1,2})?$/.test(String(row.price)) || Number(row.price)>1e7)
          throw new Error('Check serial and price on row '+(index+1));
        const code='LIST-'+String(row.serial).padStart(3,'0');
        added+=test.run(code,name,field(row.sample,false),field(row.department),Number(row.price),'Imported catalogue. Review parameters before reporting.').changes;
      }
    }
    db.exec('COMMIT');
    return {added, skipped:rows.length-added};
  } catch(err) {db.exec('ROLLBACK');throw err;}
}
