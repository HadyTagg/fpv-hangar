import { aircraftLinks, validate } from './domain.mjs';

const usedEquipment = new Map([
 ['xt-f', /xt60.*xt30.*\bfemale\b/i],
 ['iron', /\bsoldering iron kit\b/i],
 ['flux', /\b(?:soldering )?flux\b/i],
 ['pliers', /\bsmall pliers\b/i],
 ['bag', /\bavata\b.*\bbag\b/i],
 ['controller', /\b(?:remote )?controller 3\b/i],
 ['lanyard', /\bcontroller lanyard\b/i],
 ['glue', /\be6000 glue\b/i],
]);

const meteorStock = [
 { id: 'meteor-motor195-new', oldIds: ['meteor-motor195-used'], part: '19,500KV motor', category: 'Motors', match: /19[ ,]?500\s*kv/i, available: 6, used: 2 },
 { id: 'meteor-motor230-used', oldIds: [], part: '23,000KV motor', category: 'Motors', match: /23[ ,]?000\s*kv/i, available: 3, used: 3 },
 { id: 'meteor-frame-new', oldIds: ['meteor-frame-used'], part: 'frame', category: 'Frames', match: /\bframes?\b/i, available: 2, used: 1 },
];

const platformNames = {
 seeker: /^(?:DeepSpace\s+)?Seeker\s*3?\b(?:\s+(?:DJI\s+)?O4(?:\s+Pro)?)?\s*/i,
 mobula: /^(?:Happymodel\s+)?Mobula\s*8\b(?:\s+(?:DJI\s+)?O4)?\s*/i,
 meteor: /^(?:BETAFPV\s+)?(?:Meteor\s*\/\s*Air65|Meteor\s*65(?:\s+Pro)?|Air\s*65)\b(?:\s+(?:DJI\s+)?O4)?\s*/i,
};

function preserveCameraModel(state) {
 for (const [id, aircraftId, part] of [
  ['mobula-bracket', 'mobula', 'camera bracket'],
  ['meteor-bracket', 'meteor', 'camera mounting bracket'],
 ]) {
  const aircraft = state.aircraft.find(aircraft => aircraft.id === aircraftId);
  const item = state.items.find(item => item.id === id);
  if (aircraft && item?.name === aircraft.name + ' ' + part && !/\bO4(?: Pro)?$/i.test(aircraft.name)) {
   item.name = aircraft.name + ' O4 ' + part;
  }
 }
 state.inventoryCleanupRevision = 2;
 return validate(state);
}

export function cleanInventory(input) {
 if (input.inventoryCleanupRevision === 2) return input;
 const state = structuredClone(input);
 if (input.inventoryCleanupRevision === 1) return preserveCameraModel(state);
 const redirects = new Map();
 const meteor = state.aircraft.find(aircraft => aircraft.id === 'meteor');

 if (meteor) for (const stock of meteorStock) {
  const matches = state.items.filter(item => item.id === stock.id || stock.oldIds.includes(item.id) ||
   (item.category === stock.category && stock.match.test(item.name) &&
     (aircraftLinks(item).includes(meteor.id) || platformNames.meteor.test(item.name))));
  const survivor = matches.find(item => item.id === stock.id) ||
   matches.find(item => !item.archived) || matches[0];
  const combined = survivor || {
   id: stock.id, photo: '', location: '', review: false,
  };
  const installed = {};
  for (const item of matches) {
   if (item !== combined) redirects.set(item.id, combined.id);
   for (const [id, quantity] of Object.entries(item.installed)) {
    if (quantity > 0) installed[id] = (installed[id] || 0) + quantity;
   }
  }

  Object.assign(combined, {
   name: meteor.name + ' ' + stock.part,
   category: stock.category,
   available: stock.available,
   availableUsed: stock.used,
   compatible: [...new Set([meteor.id, ...matches.flatMap(item => item.compatible)])],
   installed,
   consumed: 0,
   removed: matches.reduce((sum, item) => sum + item.removed, 0),
   archived: false,
   notes: [...new Set(matches.map(item => item.notes).filter(Boolean))].join('\n'),
  });
  if (!survivor) state.items.push(combined);
 }

 state.items = state.items.filter(item => !redirects.has(item.id));
 const canonicalIds = new Set(state.items.filter(item =>
  meteor && meteorStock.some(stock => item.name === meteor.name + ' ' + stock.part)
 ).map(item => item.id));
 const fullyUsed = new Set();
 for (const [id, pattern] of usedEquipment) {
  const named = state.items.filter(item => pattern.test(item.name));
  if (named.length) for (const item of named) fullyUsed.add(item.id);
  else fullyUsed.add(id);
 }
 for (const item of state.items) {
  item.consumed = 0;
  if (['Batteries', 'Chargers'].includes(item.category) || fullyUsed.has(item.id)) {
   item.availableUsed = item.available;
  }
  if (canonicalIds.has(item.id)) continue;
  const links = aircraftLinks(item);
  for (const aircraft of state.aircraft) {
   if (!links.includes(aircraft.id)) continue;
   const prefix = platformNames[aircraft.id];
   if (prefix?.test(item.name) && !item.name.startsWith(aircraft.name + ' ')) {
    item.name = aircraft.name + ' ' + item.name.replace(prefix, '');
    break;
   }
  }
 }
 for (const purchase of state.purchases) {
  for (const line of purchase.lines) {
   if (redirects.has(line.itemId)) line.itemId = redirects.get(line.itemId);
   if (line.relatedItems) {
    line.relatedItems = [...new Set(line.relatedItems.map(id => redirects.get(id) || id))];
   }
  }
  for (const refund of purchase.refunds) {
   for (const [id, quantity] of Object.entries(refund.returns || {})) {
    const replacement = redirects.get(id);
    if (!replacement) continue;
    refund.returns[replacement] = (refund.returns[replacement] || 0) + quantity;
    delete refund.returns[id];
   }
  }
 }
 state.activity = [];
 return preserveCameraModel(state);
}

// The imported Seeker3 replacement set contains two propellers of each rotation.
export function splitSeekerPropSet(input) {
 const aircraft = input.aircraft.find(item => item.id === 'seeker');
 if (!aircraft) return input;

 const imported = input.items.find(item => item.id === 'seeker-props');
 const replacements = input.items.filter(item =>
  /\bseeker\s*3\b/i.test(item.name) && /\bprop(?:s|ellers?)?\b/i.test(item.name) &&
  /\b(?:sets?|replacements?)\b/i.test(item.name) && !/\b(?:CW|CCW)\b/i.test(item.name),
 );
 const original = imported || (replacements.length === 1 ? replacements[0] : undefined);

 // Only convert a complete set with no stock movements to attribute to a rotation.
 if (!original || original.available !== 1 || original.archived ||
     original.consumed || original.removed || Object.values(original.installed).some(Boolean) ||
     /\b(?:CW|CCW)\b/i.test(original.name)) return input;

 // New receipts and recorded movements belong to the current workflow, not the import.
 if (input.purchases.some(p=>p.lines.some(l=>l.receipt?.itemId===original.id)) ||
     input.stockHistory?.some(e=>e.itemId===original.id)) return input;

 const setId = original.id;
 const counterclockwiseId = setId + '-ccw';
 if (input.items.some(item => item.id === counterclockwiseId ||
     (/\b(?:CW|CCW)\b/i.test(item.name) && /\bprop(?:s|ellers?)?\b/i.test(item.name) &&
      /\bseeker\s*3\b/i.test(item.name)))) return input;

 const index = input.items.indexOf(original);
 const state = structuredClone(input);
 const item = state.items[index];
 const pair = {...item, available: 2, availableUsed: 2 * (item.availableUsed || 0)};
 const name = aircraft.name + ' propeller ';
 state.items.splice(index, 1,
  {...pair, name: name + 'CW'},
  {...pair, id: counterclockwiseId, name: name + 'CCW'},
 );

 // Keep the purchase as a single bundle and link both inventory rows to it.
 for (const purchase of state.purchases) {
  for (const line of purchase.lines) {
   if (line.itemId === setId || line.relatedItems?.includes(setId)) {
    line.relatedItems = [...new Set([...(line.relatedItems || []), setId, counterclockwiseId])];
   }
  }
 }
 return validate(state);
}
