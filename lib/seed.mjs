import {legacySeed} from './legacy-seed.mjs';
import {reconcile} from './reconcile.mjs';
export function seed(){return reconcile(legacySeed());}
