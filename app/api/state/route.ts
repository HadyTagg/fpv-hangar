import {upgradeOrganisation} from '../../../lib/organisation.mjs';
import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { emptyHangar, upgradeSpending } from '../../../lib/spending.mjs';
import { apply, validate } from '../../../lib/domain.mjs';
import { reconcile } from '../../../lib/reconcile.mjs';
import { cleanInventory, splitSeekerPropSet } from '../../../lib/inventory-cleanup.mjs';

export const dynamic = 'force-dynamic';
const json = (value: unknown, status = 200) =>
 Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

async function identity() {
 return await getChatGPTUser() || (import.meta.env.DEV ? { userId: 'local-qa' } : null);
}

function stateResponse(state: any, revision: number) {
 const { undoId, ...data } = state;
 return json({ data, revision, canUndo: Boolean(undoId) });
}

async function save(owner: string, revision: number, state: any, snapshotId?: string) {
 const update = env.DB!.prepare(
  'UPDATE hangars SET data=?,revision=revision+1 WHERE owner=? AND revision=?'
 ).bind(JSON.stringify(state), owner, revision);

 if (!snapshotId) return (await update.run()).meta.changes > 0;

 const snapshot = env.DB!.prepare(
  'INSERT INTO hangar_revisions (id,owner,data,created) SELECT ?,owner,data,? FROM hangars WHERE owner=? AND revision=?'
 ).bind(snapshotId, new Date().toISOString(), owner, revision);
 const [, result] = await env.DB!.batch([snapshot, update]);
 return result.meta.changes > 0;
}

async function row(owner: string) {
 const db = env.DB!;
 const select = db.prepare('SELECT data,revision FROM hangars WHERE owner=?').bind(owner);
 let current = await select.first<{ data: string; revision: number }>();
 if (!current) {
  await db.prepare('INSERT OR IGNORE INTO hangars (owner,data,revision) VALUES (?,?,0)')
   .bind(owner, JSON.stringify(upgradeOrganisation(emptyHangar()))).run();
  current = await select.first<{ data: string; revision: number }>();
 }
 for (let attempt = 0; current && attempt < 4; attempt++) {
  const before = JSON.parse(current.data);
  const data = splitSeekerPropSet(upgradeOrganisation(upgradeSpending(cleanInventory(reconcile(before)))));
  if (data === before) return { data, revision: current.revision };
  if (!before.inventoryCleanupRevision) delete data.undoId;
  if (await save(owner, current.revision, data, crypto.randomUUID())) {
   return { data, revision: current.revision + 1 };
  }
  current = await select.first<{ data: string; revision: number }>();
 }
 throw Error('Your hangar changed while opening. Reload to try again.');
}

export async function GET() {
 const user = await identity();
 if (!user) return json({ error: 'Sign in to open your hangar' }, 401);
 const { data, revision } = await row(user.userId);
 return stateResponse(data, revision);
}

export async function POST(request: Request) {
 const user = await identity();
 if (!user) return json({ error: 'Sign in required' }, 401);
 const origin = request.headers.get('origin');
 if (origin && new URL(origin).host !== new URL(request.url).host) {
  return json({ error: 'Invalid origin' }, 403);
 }
 try {
  const raw = await request.text();
  if (raw.length > 4000000) return json({ error: 'Backup is too large' }, 413);
  const { revision, command } = JSON.parse(raw);
  const owner = user.userId;
  const current = await row(owner);
  if (revision !== current.revision) {
   return json({ error: 'Another window changed your hangar. Reload before saving.' }, 409);
  }

  let next;
  let snapshotId;
  if (command.type === 'undo') {
   const undoId = current.data.undoId;
   if (!undoId) return json({ error: 'There is no action to undo.' }, 400);
   const snapshot = await env.DB!.prepare('SELECT data FROM hangar_revisions WHERE owner=? AND id=?')
    .bind(owner, undoId).first<string>('data');
   if (!snapshot) return json({ error: 'The previous action is unavailable.' }, 409);
   next = upgradeOrganisation(upgradeSpending(cleanInventory(validate(JSON.parse(snapshot)))));
  } else {
   next = upgradeOrganisation(upgradeSpending(apply(current.data, command)));
   snapshotId = crypto.randomUUID();
   next.undoId = snapshotId;
   next.inventoryCleanupRevision = current.data.inventoryCleanupRevision;
  }

  next = splitSeekerPropSet(next);
  if (!await save(owner, revision, next, snapshotId)) {
   return json({ error: 'Concurrent change detected. Reload and try again.' }, 409);
  }
  return stateResponse(next, revision + 1);
 } catch (error) {
  return json({ error: error instanceof Error ? error.message : 'Unable to save' }, 400);
 }
}
