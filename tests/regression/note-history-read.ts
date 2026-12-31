import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notes } from '../../src/ui/knowledge/client.ts';

type Page = {
  id: string;
  revision: string;
  markdown: string;
  nextCursor: string | null;
};

test('factory regression', async () => {
  const first = '# Synthetic note  \r\n\n```ts\nconst value = ';
  const last = '1;\r\n```\n\nTrailing spaces  \n';
  const markdown = first + last;
  const matching: Page = { id: 'A', revision: 'R1', markdown, nextCursor: null };
  const changed = { message: 'Note changed during read.' };
  const client = notes('synthetic', () => assert.fail('Unexpected lock'));
  const originalFetch = globalThis.fetch;
  const requests: URL[] = [];
  let pages: Page[] = [];

  function respond(...responses: Page[]) {
    requests.length = 0;
    pages = responses;
  }

  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'https://example.invalid');
    requests.push(url);
    const page = pages.shift();
    assert.ok(page, 'Unexpected Markdown request');
    return Response.json(page);
  };

  try {
    for (const mismatch of [{ id: 'B' }, { revision: 'R2' }]) {
      for (const nextCursor of [null, 'next']) {
        respond({ ...matching, ...mismatch, markdown: 'Rejected fragment', nextCursor });
        const read = client.read('A', 'R1');
        assert.equal(await read.then(() => true, () => false), false, 'factory regression');
        await assert.rejects(read, changed);
        assert.equal(requests.length, 1, 'A mismatched first page must not trigger a continuation');
        const request = requests[0]!;
        assert.equal(request.pathname, '/api/notes/A');
        assert.equal(request.searchParams.get('view'), 'markdown');
        assert.equal(request.searchParams.get('revision'), 'R1');
        assert.equal(request.searchParams.has('cursor'), false);
      }
    }

    respond(matching);
    const single = await client.read('A', 'R1');
    assert.equal(single.id, 'A');
    assert.equal(single.revision, 'R1');
    assert.equal(single.markdown, markdown);
    assert.equal(requests.length, 1);

    const opening = { ...matching, markdown: first, nextCursor: 'next' };
    const closing = { ...matching, markdown: last };
    respond(opening, closing);
    const complete = await client.read('A', 'R1');
    assert.equal(complete.markdown, markdown);
    assert.equal(complete.nextCursor, null);
    assert.equal(requests.length, 2);
    assert.equal(requests[1]!.searchParams.get('cursor'), 'next');
    assert.equal(requests[1]!.searchParams.get('revision'), 'R1');

    respond({ ...matching, revision: 'R3' });
    const current = await client.read('A');
    assert.equal(current.revision, 'R3');
    assert.equal(current.markdown, markdown);
    assert.equal(requests.length, 1);
    assert.equal(requests[0]!.searchParams.has('revision'), false);

    for (const mismatch of [{ id: 'B' }, { revision: 'R2' }]) {
      respond(opening, { ...closing, ...mismatch });
      await assert.rejects(client.read('A', 'R1'), changed);
      assert.equal(requests.length, 2);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
