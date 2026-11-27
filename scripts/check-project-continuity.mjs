import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const repository='https://github.com/JILLOnline/JILL-WEB';
const statePath='docs/PROJECT_STATE.md';
const stateUrl=repository+'/blob/jill/work-engineering-continuity-review/'+statePath;
const read=file=>readFileSync(resolve(root,file),'utf8');
const stripCode=value=>value.replace(/^`([^`]+)`$/,'$1');
const state=read(statePath);
const states=new Set([
  'Planned','In progress','Implemented locally','Locally tested',
  'Remote checkpoint verified','Integration tested','WORK preview verified',
  'Owner accepted','Released',
]);

function section(title){
  const start=state.indexOf('\n## '+title+'\n');
  assert.ok(start>=0,'Missing project-state section: '+title);
  return state.slice(start+1).split(/\n## /)[0];
}

function table(title,columns){
  const [header,separator,...rows]=section(title).split('\n')
    .filter(line=>line.startsWith('|'))
    .map(line=>line.split('|').slice(1,-1).map(cell=>cell.trim()));
  assert.deepEqual(header,columns,'Unexpected columns in '+title);
  assert.ok(separator?.length===columns.length&&rows.length,'Missing table rows: '+title);
  for(const row of rows){
    assert.ok(row.length===columns.length&&row.every(Boolean),'Incomplete row: '+title);
  }
  return rows;
}

function unique(values,label){
  assert.equal(new Set(values).size,values.length,'Duplicate '+label);
}

function links(markdown){
  return [...markdown.matchAll(/\[[^\]\n]+\]\(([^\s)]+)\)/g)].map(match=>match[1]);
}

for(const file of ['AGENTS.md','README.md','CLAUDE.md','.github/copilot-instructions.md',statePath]){
  for(const target of links(read(file))){
    if(/^https?:\/\/|^#/.test(target))continue;
    assert.ok(existsSync(resolve(root,dirname(file),target.split('#')[0])),
      file+' has a broken local reference: '+target);
  }
}
for(const [file,bootPath] of [['CLAUDE.md','AGENTS.md'],['.github/copilot-instructions.md','../AGENTS.md']]){
  const entry=read(file).trim().split('\n').filter(Boolean);
  assert.equal(entry.length,3,file+' must remain a thin pointer');
  assert.deepEqual(links(entry.join('\n')),[bootPath,stateUrl],file+' has conflicting entry points');
}
assert.ok(links(read('AGENTS.md')).includes(stateUrl),'AGENTS.md must pin the canonical state location');
assert.ok(links(read('README.md')).includes(statePath),'README must point to project state');

const refs=table('Source branch registry',['Lane','Branch','Verified remote SHA']);
unique(refs.map(([lane])=>lane),'source lane');
unique(refs.map(([,branch])=>branch),'source branch');
const adoption=table('Controlled adoption review',
  ['Proposed PR base','Review head','Verified remote SHA','Workflow implications']);
unique(adoption.map(([base])=>base),'adoption PR base');
const registered=new Set(refs.map(([,branch])=>branch));
for(const [base] of adoption){
  assert.ok(registered.has(base),'Adoption PR base missing from source registry: '+base);
}
const checkpoints=[...refs,...adoption].map(([,branch,sha])=>[stripCode(branch),stripCode(sha)]);
unique(checkpoints.map(([branch])=>branch),'checkpoint branch');
const expected=new Map(checkpoints);
for(const [branch,sha] of expected){
  assert.match(branch,/^[A-Za-z0-9_/-][A-Za-z0-9_./-]*$/,'Invalid branch name');
  assert.ok(!branch.startsWith('-')&&!branch.includes('..')&&!branch.endsWith('.')&&
    branch.split('/').every(part=>part&&!part.startsWith('.')&&!part.endsWith('.lock')),
  'Invalid checkpoint branch: '+branch);
  assert.match(sha,/^[a-f0-9]{40}$/,'Invalid checkpoint SHA for '+branch);
}

const milestones=table('Milestone evidence and next actions',
  ['Milestone','Evidence states','Evidence and remaining gaps','Next executable action']);
assert.deepEqual(milestones.map(([id])=>id),Array.from({length:11},(_,i)=>'M'+i),
  'Expected one checkpoint for each milestone M0–M10');
for(const [id,record,evidence] of milestones){
  const values=record.split(', ');
  unique(values,id+' evidence state');
  assert.ok(values.every(value=>states.has(value)),'Unknown evidence state in '+id);
  assert.ok(links(evidence).length,'Missing evidence reference for '+id);
  if(values.includes('Released')||values.includes('WORK preview verified')){
    assert.ok(links(evidence).some(link=>/\/blob\/[a-f0-9]{40}\//.test(link)),
      'Preview and release claims require an immutable evidence link in '+id);
  }
}

const environments=table('Environment and release registry',
  ['Target','Artifact or version','Evidence','Rollback and remaining gate']);
unique(environments.map(([target])=>target),'environment target');
for(const [target,,evidence] of environments){
  assert.ok(links(evidence).length,'Missing environment evidence for '+target);
}
const domains=read('docs/DOMAIN_OWNERSHIP.md').split('\n')
  .filter(line=>line.startsWith('|')).map(line=>line.split('|')[1].trim().toLowerCase())
  .filter(name=>name!=='domain'&&!/^-+$/.test(name));
unique(domains,'domain ownership table label');

if(process.argv.includes('--verify-remote')){
  const remote=execFileSync('git',['ls-remote','--heads',repository,
    ...Array.from(expected.keys(),branch=>'refs/heads/'+branch)],{encoding:'utf8'});
  const actual=new Map(remote.trim().split('\n').map(line=>{
    const [sha,ref]=line.split('\t');
    return [ref?.replace(/^refs\/heads\//,''),sha];
  }));
  for(const [branch,sha] of expected){
    assert.equal(actual.get(branch),sha,'GitHub checkpoint missing or moved: '+branch);
  }
  console.log('Verified '+expected.size+' advertised GitHub checkpoint SHAs.');
}
console.log('Project continuity references, evidence, and ownership checks passed.');
