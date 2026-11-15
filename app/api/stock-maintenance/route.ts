import { env } from 'cloudflare:workers';
import { reconcile } from '../../../lib/reconcile.mjs';
import { cleanInventory } from '../../../lib/inventory-cleanup.mjs';

export const dynamic = 'force-dynamic';

async function digest(value: string) {
 const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
 return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function POST(request: Request) {
 const proof = request.headers.get('X-Hangar-Maintenance');
 if (!proof || Date.now() > Date.parse('2026-11-15T14:36:59.673Z') || await digest(proof) !== 'c843b814d3343c141f424e05db2c98265b3b5aa9273502b9f2e7b44cb500fed8') {
  return new Response(null, { status: 404 });
 }
 const db = env.DB!;
 const owners = await db.prepare('SELECT owner FROM hangars LIMIT 2').all<{ owner: string }>();
 if (owners.results.length !== 1 || await digest(owners.results[0].owner) !== '09b283373b5ad17ea6c1fc8faf8f551458cb6396405da8bc2a386a4a9de87a8c') {
  return Response.json({ error: 'Hangar owner does not match' }, { status: 409 });
 }
 const { owner } = owners.results[0];
 const query = db.prepare('SELECT data,revision FROM hangars WHERE owner=?').bind(owner);
 for (let attempt = 0; attempt < 4; attempt++) {
  const current = await query.first<{ data: string; revision: number }>();
  if (!current) return Response.json({ error: 'Hangar not found' }, { status: 404 });
  const before = JSON.parse(current.data);
  const data = cleanInventory(reconcile(before));
  if (data !== before) {
   if (!before.inventoryCleanupRevision) delete data.undoId;
   const [, saved] = await db.batch([
    db.prepare('INSERT INTO hangar_revisions (id,owner,data,created) SELECT ?,owner,data,? FROM hangars WHERE owner=? AND revision=?')
     .bind(crypto.randomUUID(), new Date().toISOString(), owner, current.revision),
    db.prepare('UPDATE hangars SET data=?,revision=revision+1 WHERE owner=? AND revision=?')
     .bind(JSON.stringify(data), owner, current.revision),
   ]);
   if (!saved.meta.changes) continue;
  }
  return Response.json({
   cleanupApplied: data.inventoryCleanupRevision === 2,
   inventory: data.items.map(({id,name,available,availableUsed,consumed,category,archived,installed}: any) =>
    ({id,name,available,availableUsed,consumed,category,archived,installed})),
   activityCount: data.activity.length,
   aircraftNames: data.aircraft.map(({name}: any) => name),
  }, { headers: { 'Cache-Control': 'no-store' } });
 }
 return Response.json({ error: 'Concurrent change' }, { status: 409 });
}
