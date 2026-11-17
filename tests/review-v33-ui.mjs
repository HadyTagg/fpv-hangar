// Exercise the real forms against the isolated fixture produced by verifyApi.
export async function verifyPhone(log){
 if(location.origin!=='http://127.0.0.1:4173')throw Error('Disposable preview required');
 const frame=document.createElement('iframe');frame.width=412;frame.height=860;frame.src='/';document.body.append(frame);
 const doc=()=>frame.contentDocument, win=()=>frame.contentWindow;
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const check=(condition,why)=>{if(!condition)throw Error(why);};
 async function wait(fn,why){for(let n=0;n<150;n++){const v=fn();if(v)return v;await delay(40);}throw Error(why);}
 const find=t=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===t);
 async function click(fn,why){const b=await wait(fn,why);check(!b.matches(':disabled'),'Disabled '+why);b.click();await delay(75);}
 const tap=t=>click(()=>find(t),t),selector=s=>click(()=>doc().querySelector(s),s);
 const aircraft=id=>click(()=>[...doc().querySelectorAll('.aircraft-card')].find(b=>b.innerText.includes('QA aircraft '+id)),'Aircraft '+id);
 const close=()=>selector('[aria-label="Close dialog"]');
 async function fill(el,value){check(el,'Missing input');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await delay(65);}
 const get=async()=>(await(await fetch('/api/state')).json()).data;
 const qty=()=>doc().querySelector('input[type=number]');
 const action=()=>doc().querySelector('[aria-label="Stock action"]').value;
 const dest=()=>doc().querySelector('[aria-label="Stock aircraft"]').value;
 const save=async label=>{await tap(label);await wait(()=>!doc().querySelector('[role=dialog]'),'Form did not close: '+doc().querySelector('[role=alert]')?.textContent);};
 await tap('Inventory');await selector('[aria-label="Adjust QA motor"]');await fill(qty(),'3');await close();await tap('Keep draft & close');await tap('Hangar');await aircraft('A');await tap('Remove');check(action()==='uninstall'&&dest()==='A'&&qty().value==='1','Wrong remove form');
 await save('Save adjustment');let item=(await get()).items[0];check(item.available===3&&item.availableUsed===2&&item.installed.A===0,'Incorrect persisted removal');
 await tap('Resume');check(action()==='add'&&qty().value==='3','Lost Add three draft');await close();await tap('Discard');
 for(const id of ['A','B']){await tap('Hangar');await aircraft(id);await tap('Install');check(action()==='install'&&dest()===id&&qty().value==='1','Wrong install form');await save('Install 1 × QA motor');}
 item=(await get()).items[0];check(item.available===1&&item.installed.A===1&&item.installed.B===1,'Wrong aircraft split');
 await tap('Remove');check(dest()==='B','Wrong fitted aircraft');await close();log('2 PASS phone Remove, Install on both aircraft, independent Add three draft and Used count');
 await tap('Edit aircraft & notes');const notes=doc().querySelector('textarea');await fill(notes,'Keep these notes');
 const w=win(),native=w.fetch.bind(w);let release;const ids=[];
 w.fetch=async(url,opts)=>{if(url==='/api/state'&&opts?.method==='POST'){ids.push(JSON.parse(opts.body).operationId);if(ids.length===1){await new Promise(done=>release=done);return Response.json({error:'Simulated failure'},{status:503});}}return native(url,opts);};
 await tap('Save aircraft');check(notes.matches(':disabled'),'Pending notes accepted input');release();await wait(()=>!notes.matches(':disabled'),'Failed request left inputs locked');check(notes.value==='Keep these notes','Failed save lost notes');await save('Save aircraft');check(ids.length===2&&ids[0]===ids[1],'Retry changed operation ID');check((await get()).aircraft.find(a=>a.id==='B').notes==='Keep these notes','Persisted notes missing');w.fetch=native;log('6 PASS phone delayed and failed save, editing restored with values; retry ID retained');
 await tap('Purchases');await click(()=>[...doc().querySelectorAll('button.row')].find(b=>b.innerText.includes('Bundle')),'Bundle detail');await tap('Edit purchase');
 const fields=()=>[...doc().querySelectorAll('.purchase-editor label')];const field=text=>fields().find(l=>l.textContent.includes(text))?.querySelector('input');
 await fill(field('Bundle description · line 1'),'Renamed bundle');
 let preview=doc().querySelector('.change-preview').innerText;check(preview.includes('Stock unchanged')&&preview.includes('Spending unchanged'),'Description preview');await save('Save purchase');
 let bundle=(await get()).purchases.find(p=>p.id==='bundle');check(bundle.lines.length===2&&bundle.lines[1].itemId==='F'&&bundle.lines[1].unit===1000,'Lost bundle line');
 await click(()=>[...doc().querySelectorAll('button.row')].find(b=>b.innerText.includes('Renamed bundle')),'Renamed detail');await tap('Edit purchase');await fill(field('Bundle price (£) · line 1'),'32');check(doc().querySelector('.change-preview').innerText.includes('+£2.00'),'Wrong price preview');await save('Save purchase');bundle=(await get()).purchases.find(p=>p.id==='bundle');check(bundle.lines[0].unit===3200&&bundle.lines[1].unit===1000&&bundle.lines[1].itemId==='F','Price edit damaged sibling');log('3 PASS phone bundle name and price handlers, previews and persisted siblings');
 await click(()=>[...doc().querySelectorAll('summary')].find(x=>x.textContent.includes('Date and price')),'Date filters');const dates=doc().querySelectorAll('input[type=date]');await fill(dates[0],'2026-11-01');await fill(dates[1],'2026-11-30');
 const row=doc().querySelector('button.row');check(row.innerText.includes('Refund · 02/11/2026')&&row.innerText.includes('-£10.00')&&doc().body.innerText.includes('-£10.00 in this view'),'Refund row and total');log('7 PASS phone November refund date, contribution and summary');
}
