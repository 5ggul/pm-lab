import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('publish active detail coverage while retaining archived source groups', t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'peekmycar-detail-fixture-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const scripts=path.join(root,'scripts');
  const generated=path.join(root,'data','generated');
  fs.mkdirSync(scripts);
  fs.mkdirSync(generated,{recursive:true});
  for(const name of ['build-family-detail-coverage.mjs','build-catalog-list-index.mjs']){
    fs.copyFileSync(new URL(name,import.meta.url),path.join(scripts,name));
  }
  const write=(name,data)=>fs.writeFileSync(path.join(generated,name),JSON.stringify(data));
  const read=name=>JSON.parse(fs.readFileSync(path.join(generated,name),'utf8'));
  const build=()=>spawnSync(process.execPath,[path.join(scripts,'build-family-detail-coverage.mjs')],{encoding:'utf8'});
  const families=[
    {family_id:'current',active_record_count:1,generations:[{raw_group_ids:['current-group']}]},
    {family_id:'past',active_record_count:0,archived_record_count:1,generations:[{raw_group_ids:['past-group']}]}
  ];
  fs.writeFileSync(path.join(root,'data','static-model-pages.json'),'{"records":[]}');
  write('service-hierarchy.json',{families});
  write('all-car-catalog.json',{groups:[{catalog_id:'current-group',source_status:'active'},{catalog_id:'past-group',source_status:'archived'}]});
  write('all-car-calc-index.json',{rows:[{family_id:'current',powertrain:'gasoline'}]});
  const result=build();
  assert.equal(result.status,0,result.stderr||result.stdout);
  const status=read('family-detail-coverage-status.json');
  assert.equal(status.families,1);
  assert.equal(status.official_kea_detail_families,1);
  assert.deepEqual(read('catalog-list-index.json').families.map(f=>f.family_id),['current']);
  const manifest=read('family-page-bootstrap.json');
  const pastShard=read('family-page-shards/'+manifest.family_shards.past+'.json');
  const past=pastShard.records.find(record=>record.family.family_id==='past');
  assert.deepEqual(past.groups.map(group=>group.catalog_id),['past-group']);
  assert.deepEqual(past.calc_rows,[]);
  assert.equal(past.detail,null);

  write('all-car-calc-index.json',{rows:[]});
  assert.equal(build().status,1,'an active family without calculation records must block publication');
  assert.deepEqual(read('family-detail-coverage-status.json').missing_family_ids,['current']);
});
