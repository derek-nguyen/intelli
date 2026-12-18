import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

test('the agent reads feedback, revises a suggestion, and sees the human-approved question', {timeout: 30000}, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'intelli-review-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const agent = 'test-agent-only', reviewer = 'test-reviewer-only';
  const service = spawn('python3', ['notebook_api.py', '--db', join(directory, 'test.sqlite3'), '--port', '0'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: {...process.env, INTELLI_AGENT_TOKEN: agent, INTELLI_REVIEW_TOKEN: reviewer},
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exited = once(service, 'exit');
  t.after(async () => { service.kill(); await exited; });
  const lines = createInterface({input: service.stdout});
  const {value: ready} = await lines[Symbol.asyncIterator]().next();
  assert.match(ready || '', /http:\/\/127\.0\.0\.1:\d+\/review/);
  const reviewURL = ready.split(' ').at(-1);
  async function api(path, body) {
    const response = await fetch(new URL(path, reviewURL), {
      method: body ? 'POST' : 'GET',
      headers: {Authorization: 'Bearer ' + agent, 'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  }
  const thought = await api('/v1/thoughts', {request_id:'entry', text:'I enjoyed drawing the first sketch.'});
  const change = {
    request_id:'first', base_version:0, title:'Which part did I enjoy?', current_view:'I prefer sketching.',
    open_question:'Does that hold next time?', state:'open', reason:'Journal entry', thought_ids:[thought.id],
  };
  const first = await api('/v1/proposals', change);
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(reviewURL);
  async function signIn(token) {
    await page.getByLabel('Reviewer token').fill(token);
    await page.getByRole('button', {name:'Open review queue'}).click();
  }
  await signIn(agent);
  await page.waitForFunction(() => document.querySelector('#message').textContent.toLowerCase().includes('reviewer'));
  assert.equal(await page.locator('#workspace').isVisible(), false);
  await signIn(reviewer);
  await page.getByText(thought.text, {exact:true}).waitFor();
  await page.getByLabel('Feedback for the AI').fill('Keep the observation specific.');
  await page.getByRole('button', {name:'Reject proposal'}).click();
  await page.getByRole('heading', {name:'All caught up'}).waitFor();
  assert.equal((await api('/v1/proposals/' + first.id)).review_note, 'Keep the observation specific.');

  const revised = await api('/v1/proposals', {...change, request_id:'second', current_view:'I enjoyed this sketch.'});
  await page.setViewportSize({width:320,height:800});
  await page.getByRole('button', {name:'Refresh',exact:true}).click();
  await page.getByText(revised.current_view, {exact:true}).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', {name:'Approve change'}).click();
  await page.getByRole('heading', {name:'All caught up'}).waitFor();
  const final = await api('/v1/proposals/' + revised.id);
  const question = await api('/v1/questions/' + final.question_id);
  assert.equal(question.version, 1);
  assert.deepEqual(question.thoughts.map(row => row.text), [thought.text]);
  assert.equal(question.current_view, revised.current_view);
  await page.getByRole('button', {name:'Lock notebook'}).click();
  assert.equal(await page.getByLabel('Reviewer token').inputValue(), '');
});
