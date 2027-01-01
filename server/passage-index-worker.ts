import { setTimeout as wait } from 'node:timers/promises';
import {hostPool} from './host-db.ts';
import { isMainThread, workerData } from 'node:worker_threads';
import { database } from './db.ts';
import { encoder } from './embedding.ts';
import { buildIndex, indexGeneration, prepareIndex } from './passage-index.ts';

// Started only after the Knowledge Base operator has acquired its singleton lock.
// A crash in this thread must not take down receipt processing.
if (isMainThread) throw Error('Start through the Knowledge Base worker');
const url = process.env.INTELLI_PERSONAL_OPERATOR_URL;
if (!workerData?.hosted && (!url || new URL(url).pathname !== '/intelli_personal'))
  throw Error('Expected dedicated Knowledge Base database');
const pool = workerData?.hosted ? hostPool('intelli_personal_owner') : database(url);
let generation: string | undefined;
let prepared = false;
let recheck = 0;
for (;;) {
  try {
    if (!prepared) {
      await prepareIndex(pool);
      prepared = true;
    }
    if (Date.now() >= recheck || generation !== (await indexGeneration(pool))) {
      generation = await buildIndex(pool, encoder);
      recheck = Date.now() + 15 * 60_000;
    }
  } catch {
    generation = undefined;
    console.error('Passage index unavailable. Retrying.');
  }
  await wait(generation ? 1000 : 5000);
}
