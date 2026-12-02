import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';

const source='67597bb8917d55c01ea2d22955756e08af078c6b';
const worker='jill-order-desk-canary-work';
const rollback='d24915fb-aad4-4c95-94f1-da0345fc973e';
const manifestHash='b4fedba763b77ecf2b737d36bb861b685eff6870a2c295303510456c8833d93c';
const sha=value=>createHash('sha256').update(value).digest('hex');

function files(root,prefix=''){
  return readdirSync(root,{withFileTypes:true}).flatMap(entry=>{
    const name=prefix+entry.name;
    const full=path.join(root,entry.name);
    if(entry.isDirectory())return files(full,name+'/');
    assert(entry.isFile(),'Unexpected artifact entry');
    return [name];
  });
}

try {
  assert.equal(process.argv.length,3,'Pass the extracted release package directory');
  const root=path.resolve(process.argv[2]);
  const dist=path.join(root,'dist');
  assert(lstatSync(dist).isDirectory(),'Missing dist directory');
  const receipt=JSON.parse(readFileSync(path.join(root,'receipt.json'),'utf8'));
  assert.equal(receipt.source,source,'Wrong source');
  assert.equal(receipt.worker,worker,'Wrong Worker');
  assert.equal(receipt.binding_and_rollback_baseline,rollback,'Wrong rollback');
  const manifest=readFileSync(path.join(root,'SHA256SUMS.dist'));
  assert.equal(sha(manifest),manifestHash,'Wrong package fingerprint');
  assert.equal(receipt.dist_manifest_sha256,manifestHash,'Wrong receipt fingerprint');
  const known=files(dist).sort();
  assert.equal(known.length,72,'Unexpected file count');
  const actual=known.map(name=>sha(readFileSync(path.join(dist,name)))+'  '+name+'\n').join('');
  assert.equal(sha(actual),manifestHash,'Package files differ from the approved manifest');
  const config=JSON.parse(readFileSync(path.join(dist,'server','wrangler.json'),'utf8'));
  assert.equal(config.name,worker,'Wrong compiled target');
  assert.equal(config.keep_vars,false,'Unexpected plaintext inheritance');
  assert.deepEqual(config.triggers,{},'Unexpected triggers');
  assert.deepEqual(config.migrations,[],'Unexpected migrations');
  console.log(JSON.stringify({source,worker,rollback,manifest_sha256:manifestHash,files:known.length}));
} catch(error) {
  console.error(error.code==='ERR_ASSERTION'?String(error.message).split('\n')[0]:'Package read failed');
  process.exitCode=1;
}
