export function legacySeed(){
 const aircraft=[['seeker','DeepSpace Seeker 3 O4 Pro','3-inch • DJI O4 Pro'],['mobula','Happymodel Mobula8 O4','2-inch • DJI O4'],['meteor','BETAFPV Meteor65 Pro','65mm whoop • earlier records also say Air65 O4']].map(([id,name,notes])=>({id,name,notes,date:'',photo:'',archived:false}));
 const rows=[
 ['goggles','DJI Goggles 3','Equipment',1,[]],
 ['seeker-frame','Seeker frame kit','Frames',2,['seeker']],
 ['seeker-motor','Aether 1505 4000KV motor','Motors',4,['seeker']],
 ['seeker-fc','HAKRC F722 Mini V2 40A flytower','Electronics',1,['seeker']],
 ['mobula-frame','Mobula8 frame','Frames',3,['mobula'],'21 October: used one frame, 4 → 3. Older September count was 1; intervening additions not itemised.'],
 ['mobula-motor','Mobula8 11000KV motor','Motors',4,['mobula']],
 ['mobula-canopy','Mobula8 canopy','Frames',4,['mobula'],'21 October: used one canopy, 5 → 4.'],
 ['mobula-bracket','Mobula8 O4 camera bracket','Accessories',5,['mobula'],'21 October: added one camera mounting bracket, 4 → 5; no new cost given.'],
 ['mobula-cw','Mobula8 propeller CW','Propellers',10,['mobula'],'Later user update: used 2, 12 → 10.'],
 ['mobula-ccw','Mobula8 propeller CCW','Propellers',10,['mobula'],'Later user update: used 2, 12 → 10.'],
 ['mobula-nd16','Mobula8 ND16 filter','Accessories',1,['mobula']],
 ['meteor-cw','Meteor / Air65 propeller CW','Propellers',14,['meteor'],'12 September: used two, 16 → 14.'],
 ['meteor-ccw','Meteor / Air65 propeller CCW','Propellers',14,['meteor'],'12 September: used two, 16 → 14.'],
 ['lava1','Lava 1S 300mAh battery','Batteries',9,['meteor'],'28 August: six discarded from original 15; expenditure retained.'],
 ['lava2','Lava 2S 450mAh battery','Batteries',6,['mobula'],'August snapshot. October mentions 500mAh batteries; relationship unclear. No extra batteries assumed.'],
 ['sub250','Sub250 4S 720mAh battery','Batteries',6,['seeker']],
 ['whoopstor','VIFLY WhoopStor 3','Chargers',1,[]],['toothstor','VIFLY ToothStor','Chargers',1,[]],['hota','HOTA D6 Pro','Chargers',1,[]],
 ['parallel','XT30 parallel board + banana adapter','Accessories',1,[]],['xt-f','XT60 → XT30 adapter (female)','Accessories',2,[]],['xt-m','XT60 → XT30 adapter (male)','Accessories',2,[]],['bt','BT2.0 → PH2.0 cable','Accessories',6,[]],
 ['antenna60','Happymodel 5.8GHz 60mm dipole','Electronics',4,['mobula'],'Earlier purchase mentioned six; later stock snapshot four. Movement unconfirmed.'],
 ['iron','Soldering iron kit','Tools',1,[]],['flux','Soldering flux','Tools',1,[]],['pliers','Small pliers','Tools',1,[]],
 ['bag','DJI Goggles bag','Accessories',1,[]],['controller','DJI FPV Controller 3','Equipment',1,[]],['lanyard','DJI controller lanyard','Accessories',1,[]],
 ['antenna47','Happymodel 47mm U.FL dipole antenna','Electronics',5,['mobula'],'Five-pack reported 28 August for £5.93.'],
 ['nd8','Mobula8 ND8 filter','Accessories',1,['mobula'],'21 October: used one, 2 → 1.'],['uv','Mobula8 UV filter','Accessories',1,['mobula']],
 ['fov','Mobula8 FOV extender','Accessories',1,['mobula'],'21 October: used one, 2 → 1.'],['glue','E6000 glue','Tools',1,[],'21 October: bought one for £7.99.']
 ];
 const costs=[
 ['goggles','DJI Goggles 3 + bag',52053,'Equipment','',['goggles','bag']],['controller','DJI FPV Controller 3',13900,'Equipment','',['controller']],['lanyard','DJI controller lanyard',1499,'Accessories','',['lanyard']],
 ['seeker','DeepSpace Seeker 3 bundle',55000,'Aircraft','seeker',['seeker-frame','seeker-motor','seeker-fc']],['sub250','6 × Sub250 4S 720mAh batteries',9089,'Batteries','seeker',['sub250']],['hota','HOTA D6 Pro charger',7395,'Chargers','',['hota']],['adapter','XT60 ↔ XT30 adapter',499,'Accessories','',[]],
 ['meteor','Meteor65 Pro O4',17440,'Aircraft','meteor',[]],['original-spares','Original spares, batteries & charger order',20255,'Other','meteor',[]],['matrix','Matrix flight controller',3428,'Electronics','meteor',[]],['extra-spares','Additional spares order',5866,'Other','',[]],['parallel','XT30 parallel board',999,'Accessories','',['parallel']],
 ['fpvuk','FPVUK membership',2499,'Compliance & software','',[]],['caa','CAA IDs',1179,'Compliance & software','',[]],['uncrashed','Uncrashed simulator',1099,'Compliance & software','',[]],
 ['mobula','Mobula8 package / additions (unitemised)',26216,'Other','mobula',[]],['shared','Shared power, charging & spares additions',7975,'Other','',[]],
 ['tools-spares','Mobula8 spares & tools (three unallocated charges)',3856,'Other','',['mobula-cw','mobula-ccw','mobula-canopy','mobula-bracket','iron','flux','pliers']],['antenna47','5 × Happymodel 47mm dipole antennas',593,'Electronics','mobula',['antenna47']],['props','Meteor propeller pack: 12 CW + 12 CCW',682,'Propellers','meteor',['meteor-cw','meteor-ccw']],
 ['caa-renewal','CAA Operator ID renewal',1234,'Compliance & software','',[]],['glue','E6000 glue',799,'Tools','',['glue']]
 ];
 const purchases=costs.map(([id,name,cost,category,aircraft,relatedItems],j)=>({id:'history-'+id,date:'',reportedDate:j<15?'2026-01-26':j<18?'2026-08-23':j===18?'2026-08-28':j===19?'2026-09-02':'2026-10-21',supplier:'',reference:'',aircraft,shipping:0,discount:0,lines:[{name,qty:1,unit:cost,category,track:false,itemId:'',relatedItems}],refunds:[],imported:true,notes:(j<15?'Recovered from January cost summary accepted by the user as the £1,922 baseline.':j<17?'User-reported August additions £262.16 + £79.75 = £341.91; exact order contents unavailable.':j===17?'23 August user additions: three charges £16.13 + £3.69 + £18.74 = £38.56. Exact item/order allocation unavailable; retained as one historical group.':j===18?'User explicitly reported five 47mm antennas for £5.93.':j===19?'User explicitly reported 12 CW + 12 CCW propellers for £6.82.':'Recovered October 21 user update.')+' Actual purchase date and supplier unconfirmed. Bundles remain bundled. Imported stock already reflects historical purchases; no stock added twice.'}));
 return {version:1,aircraft,items:rows.map(([id,name,category,available,compatible,notes])=>({id,name,category,available,compatible,installed:{},consumed:id==='lava1'?6:['mobula-cw','mobula-ccw','meteor-cw','meteor-ccw'].includes(id)?2:0,removed:0,notes:notes||'Historical stock snapshot; verify current quantity.',source:'Recovered Permanent - Drones / Inventory and Costs conversation records, January–October 2026.',review:id!=='goggles',photo:'',location:'',condition:'',archived:false})),purchases,activity:[],references:[{label:'January accepted baseline',pence:192200},{label:'August historical baseline',pence:230840},{label:'September recorded total',pence:231522},{label:'October 21 historical reference',pence:242261}],importNotes:['Recovered ledger totals £2,335.55. An additional £87.06 is implied by the later £2,422.61 reference but its purchase records could not be recovered; no balancing transaction has been invented.','The January £1,922.00 baseline plus August additions £341.91 + £38.56 + £5.93 reconciles to £2,308.40. September propellers add £6.82 to £2,315.22. CAA renewal £12.34 and E6000 glue £7.99 add £20.33.','Purchase dates and suppliers are unknown. Reported dates are conversation dates, not assumed purchase dates. Undated records count in all-time totals only.','October stock updates supersede earlier Mobula frames, canopies, camera brackets, ND8 filter and propeller quantities. FOV extender and E6000 glue have been added. Most remaining counts are older snapshots requiring review.','Earlier records use Air65 O4 while current records name Meteor65 Pro. No fourth aircraft assumed. Seeker spare propeller quantity and current CrazyF405HD / Matrix FC installation status are unclear; no available stock invented.','Individual prices inside bundled orders are unknown. Historical related-item links document shared purchase cost without duplicating cost or stock. Original expenditure category labels are not fully recoverable.']};
}
