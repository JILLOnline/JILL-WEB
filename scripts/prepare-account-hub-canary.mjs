import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertRewardsWorkConfig, WORK_STORE} from './verify-rewards-work-target.mjs';

// Creates an IGNORED local-only Shopify WORK app project, preserving the
// existing release UIDs. Minimal/hub entries are presentation diagnostics;
// --read intentionally loads authenticated Shopify Customer Account data and
// is NOT a no-network/no-side-effect runtime browser acceptance.
// This preparer never invokes Shopify CLI, deploys, or touches LIVE config.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workdir = path.join(root, '.work-account-canary');
const sentinel = '.jill-work-canary.json';
const appConfig = 'shopify.app.work.toml';
const modules = [
  ['jill-account-dashboard','Dashboard.jsx','My JILL'],
  ['jill-account-coupons','Coupons.jsx','Coupons'],
  ['jill-account-home','AccountHome.jsx','JILL Settings'],
];
const HUB_PAGE_FILES = Object.freeze([
  'Overview.jsx','RecentRequests.jsx','Rewards.jsx','Coupons.jsx',
  'CustomOrders.jsx','ConversationMessages.jsx','RequestConversation.jsx','Messages.jsx',
  'ContactRequests.jsx','ContactThread.jsx','ContactConversationV2.jsx',
  'Celebrations.jsx','SavedPreferences.jsx','Settings.jsx',
]);
const HUB_SHARED_FILES = Object.freeze([
  'rewards.mjs','customer-account-api.mjs','customer-coupons.mjs',
  'customer-custom-orders.mjs','custom-order-message-inbox.mjs',
  'custom-order-conversation-view.mjs','customer-message-selection.mjs',
  'customer-contact-tickets.mjs','customer-contact-claim.mjs',
  'customer-contact-thread.mjs','customer-contact-conversation-v2.mjs',
  'customer-contact-draft-ledger.mjs','myjill-account-scope.mjs',
]);
// A single immutable manifest owns actual canary copy and offline graph QA.
// Missing relative imports must fail CI BEFORE any Shopify developer session.
export const WORK_MYJILL_READ_SOURCE_MANIFEST = Object.freeze([
  'extensions/jill-account-dashboard/src/hub/AccountHub.jsx',
  'extensions/jill-account-dashboard/src/hub/ConnectedHub.jsx',
  'extensions/jill-account-dashboard/src/hub/routes.mjs',
  ...HUB_PAGE_FILES.map(name=>'extensions/jill-account-dashboard/src/pages/'+name),
  'extensions/jill-account-dashboard/src/pages/custom-order-presentation.mjs',
  'extensions/jill-account-dashboard/src/pages/myjill-order-activity.mjs',
  'extensions/jill-account-dashboard/src/pages/myjill-recent-requests.mjs',
  'extensions/jill-account-dashboard/src/rewards/RewardsCard.jsx',
  'extensions/jill-account-dashboard/src/rewards/account-transport.mjs',
  ...HUB_SHARED_FILES.map(name=>'shared/'+name),
]);

export function makeCanaryModule(handle, mode = 'minimal') {
  if (!['minimal','hub','read','template'].includes(mode)) throw new Error('Unsupported WORK canary mode');
  if (!modules.some(([dir]) => dir === handle)) throw new Error('Unexpected extension target');
  if (['hub','read','template'].includes(mode) && handle === 'jill-account-dashboard') {
    const component = (mode === 'read' || mode === 'template') ? 'ConnectedHub' : 'AccountHub';
    return `import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import ${component} from './hub/${component}.jsx';

export default async () => {
  render(<${component} />, document.body);
};
`;
  }
  const heading = modules.find(([dir]) => dir === handle)?.[2];
  const message = handle === 'jill-account-home'
    ? 'JILL WORK Profile extension rendered.'
    : `JILL WORK ${heading} full-page extension rendered.`;
  const content = handle === 'jill-account-home'
    ? `<s-section><s-text>${message}</s-text></s-section>`
    : `<s-page heading="${heading}" subheading="JILL WORK extension delivery test">
      <s-section>
        <s-heading>WORK runtime confirmed</s-heading>
        <s-text>${message}</s-text>
      </s-section>
    </s-page>`;
  return `import '@shopify/ui-extensions/preact';
import {render} from 'preact';

export default async () => {
  render(${content}, document.body);
};
`;
}

export function prepareCanary(mode) {
  assert.ok(['minimal','hub','read','template'].includes(mode), 'Canary must be minimal, hub, read or template');
  const configPath = path.join(root, appConfig);
  if (!fs.existsSync(configPath)) {
    throw new Error('Missing linked WORK app config; run the existing WORK app link flow first.');
  }
  const config = fs.readFileSync(configPath, 'utf8');
  const verified = assertRewardsWorkConfig(config);
  assert.equal(verified.store, WORK_STORE);
  const dependencyDirectory = path.join(root,'node_modules');
  if (!fs.existsSync(dependencyDirectory)) {
    throw new Error('Missing local dependencies; run npm install in the repository first.');
  }

  // Only ever clean our own ignored, sentinel-marked directory.
  if (fs.existsSync(workdir)) {
    const infoPath = path.join(workdir,sentinel);
    if (!fs.existsSync(infoPath)) throw new Error('Refusing to overwrite unknown canary directory.');
    const info = JSON.parse(fs.readFileSync(infoPath,'utf8'));
    if (info.owner !== 'jill-account-hub-work-canary' || info.store !== WORK_STORE) {
      throw new Error('Refusing to delete an unrecognized preview directory.');
    }
    fs.rmSync(workdir,{recursive:true,force:true});
  }
  fs.mkdirSync(workdir,{recursive:true});
  fs.writeFileSync(path.join(workdir,sentinel),JSON.stringify({
    owner:'jill-account-hub-work-canary',store:WORK_STORE,mode,
  })+'\n');
  // A Shopify CLI preview can check dependency state in its --path project.
  // Do not run this repository's large postinstall validation from an isolated
  // throwaway folder that intentionally has no theme/, scripts/ or backend/.
  // Preserve exact dependency/workspace versions and only remove postinstall.
  const pkg = JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
  if (pkg.scripts) delete pkg.scripts.postinstall;
  fs.writeFileSync(path.join(workdir,'package.json'),JSON.stringify(pkg,null,2));
  for (const filename of ['package-lock.json','.npmrc',appConfig]) {
    const from = path.join(root,filename);
    if (fs.existsSync(from)) fs.copyFileSync(from,path.join(workdir,filename));
  }
  // WORK app configuration may contain merchant-specific URLs; local-only and
  // gitignored. Preserve restrictive permission where supported.
  try { fs.chmodSync(path.join(workdir,appConfig),0o600); } catch {}

  // Resolve local installed dependencies from the original checked-out repo
  // without duplicating an entire node_modules tree in this throwaway copy.
  fs.symlinkSync(dependencyDirectory,path.join(workdir,'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir');
  for (const [handle,moduleName] of modules) {
    const dest = path.join(workdir,'extensions',handle);
    const base = path.join(root,'extensions',handle);
    fs.mkdirSync(path.join(dest,'src'),{recursive:true});
    fs.copyFileSync(path.join(base,'shopify.extension.toml'),
      path.join(dest,'shopify.extension.toml'));
    fs.copyFileSync(path.join(base,'package.json'),
      path.join(dest,'package.json'));

    // Shopify's JSX bundler reads tsconfig from each extension directory.
    // If it is omitted, esbuild falls back to react/jsx-runtime, while these
    // extensions depend on Preact only. Always copy and assert the canonical
    // runtime mapping rather than installing React or masking the build error.
    const jsxConfigFile = path.join(base,'tsconfig.json');
    const jsxConfig = JSON.parse(fs.readFileSync(jsxConfigFile,'utf8'));
    if (jsxConfig.compilerOptions?.jsx !== 'react-jsx' ||
        jsxConfig.compilerOptions?.jsxImportSource !== 'preact') {
      throw new Error('Missing canonical Preact JSX runtime config for ' + handle);
    }
    fs.copyFileSync(jsxConfigFile,path.join(dest,'tsconfig.json'));

    fs.writeFileSync(path.join(dest,'src',moduleName),
      makeCanaryModule(handle,mode));
    if (['hub','read','template'].includes(mode) && handle === 'jill-account-dashboard') {
      fs.mkdirSync(path.join(dest,'src','hub'),{recursive:true});
      fs.copyFileSync(path.join(base,'src','hub','AccountHub.jsx'),
        path.join(dest,'src','hub','AccountHub.jsx'));
      fs.copyFileSync(path.join(base,'src','hub','routes.mjs'),
        path.join(dest,'src','hub','routes.mjs'));
      fs.mkdirSync(path.join(dest,'src','pages'),{recursive:true});
      for (const page of HUB_PAGE_FILES) {
        fs.copyFileSync(path.join(base,'src','pages',page),
          path.join(dest,'src','pages',page));
      }
      // Custom Orders has exactly one presentation formatter. Keep its
      // WORK canary copy next to the canonical screen, without a new API owner.
      fs.copyFileSync(path.join(base,'src','pages','custom-order-presentation.mjs'),
        path.join(dest,'src','pages','custom-order-presentation.mjs'));
      // Canonical signed-list filters contain only statuses and IDs.
      fs.copyFileSync(path.join(base,'src','pages','myjill-order-activity.mjs'),
        path.join(dest,'src','pages','myjill-order-activity.mjs'));
      // Home's signed recent request reader has no independent identity
      // store; ship its small read-only projection with the WORK canary.
      fs.copyFileSync(path.join(base,'src','pages','myjill-recent-requests.mjs'),
        path.join(dest,'src','pages','myjill-recent-requests.mjs'));
      // Reuse the one canonical Rewards UI and Customer Account transaction
      // transport in the WORK-only hub preview (no copied backend engine).
      fs.mkdirSync(path.join(dest,'src','rewards'),{recursive:true});
      for (const module of ['RewardsCard.jsx','account-transport.mjs']) {
        fs.copyFileSync(path.join(base,'src','rewards',module),
          path.join(dest,'src','rewards',module));
      }
      fs.mkdirSync(path.join(workdir,'shared'),{recursive:true});
      for (const filename of HUB_SHARED_FILES) {
        fs.copyFileSync(path.join(root,'shared',filename),
          path.join(workdir,'shared',filename));
      }
      if (mode === 'read' || mode === 'template') {
        fs.copyFileSync(path.join(base,'src','hub','ConnectedHub.jsx'),
          path.join(dest,'src','hub','ConnectedHub.jsx'));
      }
    }
  }
  // The normal source tree is untouched. Shopify CLI --path points ONLY here.
  const expectedHandles = fs.readdirSync(path.join(workdir,'extensions')).sort();
  assert.deepEqual(expectedHandles, modules.map(([h])=>h).sort());
  console.log('WORK-only '+mode+' canary prepared under .work-account-canary/');
  console.log('No original source, release version, backend or customer data changed.');
  console.log('Shopify CLI must be run with --path .work-account-canary --config work --store '+WORK_STORE);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv.includes('--template') ? 'template' : (process.argv.includes('--read') ? 'read' : (process.argv.includes('--hub') ? 'hub' : 'minimal'));
  prepareCanary(mode);
}
