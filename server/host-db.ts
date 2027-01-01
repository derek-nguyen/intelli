import { readFileSync } from 'node:fs';
import { database } from './db.ts';

export function hostPool(
  role:
    | 'studio_app'
    | 'studio_reader'
    | 'intelli_personal_web'
    | 'intelli_personal_read'
    | 'intelli_personal_append'
    | 'intelli_personal_owner',
  db = 'intelli_personal',
) {
  const password = readFileSync('/run/credentials/' + role, 'utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(password)) throw Error('Invalid database credential');
  return database('postgresql://' + role + ':' + password + '@127.0.0.1/' + db);
}
