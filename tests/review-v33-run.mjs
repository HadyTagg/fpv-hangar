import {verifyApi} from './review-v33-api.mjs';
import {verifyPhone} from './review-v33-ui.mjs';
const log=s=>document.querySelector('pre').textContent+=s+'\n';
document.querySelector('button').onclick=async event=>{
 event.target.disabled=true;
 try{await verifyApi(log);await verifyPhone(log);log('ALL PASS');}
 catch(error){log('FAIL '+error.message+' '+error.stack);}
};
