import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { access } from '../server/contracts.ts';

const token = () => randomBytes(32).toString('hex');
const file = process.env.INTELLI_ACCESS_FILE;
if (!file) throw Error('Choose a private INTELLI_ACCESS_FILE outside the checkout.');
const config = access.parse({
  owner: 'studio',
  clients: [
    { id: 'reviewer', token: token(), reviewer: true, deal: true },
    { id: 'assistant', token: token() },
    { id: 'reader', token: token() },
  ],
});
writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
