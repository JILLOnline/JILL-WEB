import {createHash} from 'node:crypto';

/** @param {string} json @param {string|null} [owner] */
export function hashWorkContactTicketRecord(json,owner=null){
 const prefix=owner
  ?'jill_work_contact_ticket_owner_v1\n'+owner+'\n'
  :'jill_work_contact_ticket_v1\n';
 return createHash('sha256').update(prefix+json,'utf8').digest('hex');
}
