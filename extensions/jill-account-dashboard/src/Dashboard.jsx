import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {accountConnection} from '../../../shared/customer-account-connection.mjs';
import ConnectedHub from './hub/ConnectedHub.jsx';
import {queryCustomerAccount} from '../../../shared/customer-account-api.mjs';

// One full-page Shopify customer-account entrypoint. The My JILL hub owns
// navigation; RewardsCard owns the only redemption UI/state machine.
// App release is gated on authenticated WORK browser and checkout QA.
export default async () => {
  let connectedAccount=false;
  try {
    const data=await queryCustomerAccount('query JillAccountShop { shop { myshopifyDomain } }');
    connectedAccount=Boolean(accountConnection.gateway)&&data?.shop?.myshopifyDomain===accountConnection.shop;
  } catch {
    // Keep the account usable if WORK storefront verification is unavailable.
  }
  render(<ConnectedHub workContactPreview={connectedAccount} />, document.body);
};
