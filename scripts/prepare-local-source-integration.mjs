// Read-only Git inventory. No branch/worktree changes, patch application,
// network access, credential reads or runtime inspection.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const baseline='d98ecef49696a249757fca8fcba37b3c59df6e0b';
const candidate=process.argv[2];
if(!/^[a-f0-9]{40}$/.test(candidate||''))throw Error('Pass an exact full source commit SHA');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
const digest=value=>createHash('sha256').update(value).digest('hex');
git('merge-base','--is-ancestor',baseline,candidate);
const pins=git('rev-list','--reverse','--first-parent',baseline+'..'+candidate).trim().split('\n').filter(Boolean);
let previous=baseline;
const commits=pins.map(sha=>{
 const [tree,parent,subject]=git('show','-s','--format=%T%n%P%n%s',sha).trim().split('\n');
 if(parent!==previous)throw Error('Nonlinear source chain: review separately');
 const files=git('diff','--name-only',parent,sha).trim().split('\n').filter(Boolean);
 const evidenceOnly=files.every(file=>file.startsWith('docs/'));
 const milestone=/Home|M0/.test(subject)?'M0':/Requests|chevron/.test(subject)?'M1':/Contact/.test(subject)?(/read dependencies/.test(subject)?'M2':'M3'):/quote|quotes|history/.test(subject)&&!/draft/i.test(subject)?'M4':/invoice|Orders|commerce|draft|Shopify|immutable native/i.test(subject)?'M5':'checkpoint/backlog';
 const row={sha,tree,parent,depends_on:previous,milestone,subject,evidence_only:evidenceOnly,files,
  patch_sha256:digest(git('diff','--binary',parent,sha))};previous=sha;return row;
});
const owners=new Map();
for(const c of commits)for(const file of c.files){if(!owners.has(file))owners.set(file,[]);owners.get(file).push(c.sha);}
const overlaps=[...owners].filter(([,shas])=>shas.length>1).sort(([a],[b])=>a.localeCompare(b)).map(([file,shas])=>({file,ordered_commits:shas}));
const protectedFile='services/jill-order-desk/app-home/app/styles/request-actions.css';
const protectedBase=digest(git('show',baseline+':'+protectedFile));
const protectedCandidate=digest(git('show',candidate+':'+protectedFile));
if(protectedBase!==protectedCandidate)throw Error('Selected PR209 stylesheet differs');
const evidence=git('ls-tree','-r','--name-only',candidate,'docs/evidence').trim().split('\n').filter(x=>x.endsWith('/README.md'));
console.log(JSON.stringify({format_version:1,baseline,candidate,candidate_tree:git('show','-s','--format=%T',candidate).trim(),
 preparation_only:true,combined_candidate_tested:false,assembly:'Already one descendant chain. Future authorized checkout of exact candidate; do not reapply overlapping branch patches.',
 protected_pr209:{file:protectedFile,sha256:protectedCandidate,unchanged:true},
 excluded_local_state:['primary checkout dirty Requests source and local runtime artifacts','reconciled reference worktree dirty staging helper','any uncommitted or unlisted branch changes'],
 commits,overlaps,evidence_indexes:evidence,
 holds:['M0 runtime','0003 migration boundary','authenticated WORK acceptance','all provider execution and customer feature activation'],
 validation_prerequisites:['Node 24 with node:sqlite','locked HQ dependencies for typecheck/build','Contact fixture tools: Preact 10.27.1, linkedom 0.18.12, esbuild (see retained Contact evidence)','No provider credentials or network required for fixture tests'],
 independent_validation_commands:[
 'node scripts/test-jill-order-desk-home.mjs','node scripts/test-work-hq-requests-layout.mjs',
 'node scripts/test-myjill-contact-composition.mjs','node scripts/test-myjill-contact-draft-receipts.mjs',
 'node scripts/test-work-quote-source-boundary.mjs','node scripts/test-work-quote-decision-history.mjs',
 'node scripts/test-work-accepted-draft-intent.mjs','node scripts/test-work-draft-order-read.mjs',
 'node scripts/test-jill-merchant-auth.mjs','node scripts/check-account-hub-architecture.mjs','node scripts/check-custom-order-contract.mjs',
 'npm run typecheck --prefix services/jill-order-desk/app-home','npm run build --prefix services/jill-order-desk/app-home'],
 validation_note:'Plan only; reuse retained package evidence. A future authorized integration candidate requires affected contract/guard checks. Existing 0003 failure is a separate HOLD, never bypassed.'
},null,2));
