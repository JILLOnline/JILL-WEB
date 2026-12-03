(() => {
  'use strict';
  const ENDPOINT='/apps/jill-custom-order/contact';
  const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const CLAIM=/^[A-Za-z0-9_-]{43}$/;
  const INPUTS=Object.freeze({
    name:'contact[name]',email:'contact[email]',
    phone:'contact[Phone]',reason:'contact[Reason]',
    message:'contact[body]',preferred_contact:'contact[Preferred contact]',
    reviewed:'contact[Reviewed details]',
  });
  const DETAILS=Object.freeze({
    order_number:'contact[Order number]',
    product_name:'contact[Product]',
    business_name:'contact[Business or organization]',
    business_link:'contact[Business link]',
    website_area:'contact[Page or area]',
    device:'contact[Device or browser]',
    reference_images:'contact[Has reference images]',
  });
  const VALID_REASONS=new Set([
    'existing','shipping','product','custom','pickup','business','website','other',
  ]);
  function single(map,key,optional=false) {
    const values=map.get(key)||[];
    if(values.length>1||(values.length===0&&!optional))
      throw Error('contact_field_ambiguous');
    return values[0]||'';
  }
  function normalizedForm(entries,uuid,claimToken){
    if(typeof uuid!=='string'||!UUID.test(uuid))throw Error('contact_id_invalid');
    if(typeof claimToken!=='string'||!CLAIM.test(claimToken))
      throw Error('contact_claim_invalid');
    const map=new Map();
    for(const [key,value] of entries){
      if(typeof key!=='string'||typeof value!=='string')
        throw Error('contact_field_invalid');
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(value);
    }
    const record={ticket_id:'jill:contact:'+uuid.toLowerCase(),
      claim_token:claimToken};
    for(const [key,field] of Object.entries(INPUTS))
      record[key]=single(map,field,key==='phone').trim();
    record.reviewed=record.reviewed==='Yes';
    record.details={};
    for(const [key,field] of Object.entries(DETAILS))
      record.details[key]=single(map,field,true).trim();
    if(!VALID_REASONS.has(record.reason)||
       (record.preferred_contact!=='Email'&&record.preferred_contact!=='Phone')||
       !record.reviewed||record.name.length<1||record.name.length>120||
       !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)||
       record.email.length>254||record.phone.length>40||
       record.message.length<1||record.message.length>3000||
       (record.preferred_contact==='Phone'&&record.phone.length<3)||
       (['existing','shipping'].includes(record.reason)&&
        !record.details.order_number)||
       Object.values(record.details).some(x=>x.length>200)||
       !['','Yes','No'].includes(record.details.reference_images))
      throw Error('contact_fields_invalid');
    return record;
  }
  const origin='https://jillonlinestore.com';
  const enabled='[data-jill-live-contact="enabled"]';
  const initialized=new WeakSet();

  function activate(root){
    const form=root.querySelector('form');
    const button=form?.querySelector('button[type="submit"]');
    const status=root.querySelector('[data-live-contact-status]');
    if(location.origin!==origin||!form||!button||!status||initialized.has(form))return;
    initialized.add(form);
    let pending=null;
    let sending=false;
    let received=false;
    const show=(message,error=false)=>{
      status.setAttribute('role',error?'alert':'status');
      status.textContent=message;
    };
    const setDisabled=value=>{
      button.disabled=value;
      button.setAttribute('aria-disabled',String(value));
    };
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(sending||received||!form.reportValidity())return;
      try{
        const entries=[...new FormData(form)];
        const draft=normalizedForm(entries,'00000000-0000-4000-8000-000000000000','A'.repeat(43));
        const snapshot=JSON.stringify(draft);
        if(pending&&pending.snapshot!==snapshot){
          show('Restore the original details to retry the same message.',true);
          return;
        }
        if(!pending){
          const seed=crypto.getRandomValues(new Uint8Array(32));
          const token=btoa(String.fromCharCode(...seed))
            .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
          pending={snapshot,record:{...normalizedForm(entries,crypto.randomUUID(),token),account_expected:true}};
        }
      }catch{
        show('Check the required contact fields and try again.',true);
        return;
      }
      sending=true;
      setDisabled(true);
      show('Sending your message…');
      try{
        const response=await fetch(ENDPOINT,{
          method:'POST',headers:{'content-type':'application/json',accept:'application/json'},
          credentials:'same-origin',redirect:'error',body:JSON.stringify(pending.record),
          signal:AbortSignal.timeout(20000),
        });
        const result=await response.json();
        if(!response.ok||result?.version!==1||result.operation!=='jill.contact.intake.result'||
          result.ok!==true||result.account_linked!==true||result.ticket_id!==pending.record.ticket_id||
          !['received','already_received'].includes(result.code)){
          if(result?.code==='invalid_request'){
            pending=null;
            show('Check the contact fields and try again.',true);
            return;
          }
          throw Error('contact_receipt_unconfirmed');
        }
        received=true;
        show('Message received. Open My JILL Inbox to follow the conversation.');
      }catch{
        show('Your receipt could not be verified. Press Send message again to retry this same ticket.',true);
      }finally{
        sending=false;
        setDisabled(received);
      }
    });
    setDisabled(false);
  }

  function boot(scope=document){
    if(scope.matches?.(enabled))activate(scope);
    scope.querySelectorAll(enabled).forEach(activate);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>boot(),{once:true});
  else boot();
  document.addEventListener('shopify:section:load',event=>boot(event.target));
})();

