import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';

import {loadCustomerAccountStorefront} from '../../../shared/rewards.mjs';


export default function extension() {
  render(<JillSettingsHeader />, document.body);
}

function JillSettingsHeader() {
  const [store, setStore] = useState('');
  useEffect(() => {
    let active = true;
    loadCustomerAccountStorefront()
      .then((origin) => { if (active) setStore(origin); })
      .catch((error) => console.warn('JILL Settings storefront unavailable', error));
    return () => { active = false; };
  }, []);
  return <s-section heading="Settings">
    <s-stack direction="inline" gap="base">
      <s-button href="extension:jill-account-dashboard/">Dashboard</s-button>
      {store&&<s-button href={store}>Back to JILL</s-button>}
      {store&&<s-button href={store+'/pages/contact'}>Contact JILL</s-button>}
    </s-stack>
  </s-section>;
}
