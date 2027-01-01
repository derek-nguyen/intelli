import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { provider } from '../server/host-oidc.ts';

const origin = 'https://intelli.example';
const issuer = 'https://identity.example';
const clientId = 'intelli';
const callback = origin + '/auth/oidc/callback';
const options = { issuer, clientId, clientSecret: 'synthetic', subject: 'owner' };
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');

async function attempt(override: object = {}, badSignature = false) {
  let nonce = '',
    challenge = '';
  const client = provider(origin, options, async (input, init) => {
    const url = String(input);
    if (url === issuer + '/.well-known/openid-configuration')
      return Response.json({
        issuer,
        authorization_endpoint: issuer + '/authorize',
        token_endpoint: issuer + '/token',
        jwks_uri: issuer + '/keys',
        id_token_signing_alg_values_supported: ['RS256'],
      });
    if (url === issuer + '/keys')
      return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256' }] });
    assert.equal(url, issuer + '/token');
    const fields = new URLSearchParams(String(init.body));
    assert.equal(fields.get('redirect_uri'), callback);
    assert.equal(fields.get('code'), 'single-use');
    assert.equal(createHash('sha256').update(fields.get('code_verifier')!).digest('base64url'), challenge);
    assert.equal(
      new Headers(init.headers).get('authorization'),
      'Basic ' + Buffer.from('intelli:synthetic').toString('base64'),
    );
    const iat = Math.floor(Date.now() / 1000);
    const body =
      encode({ alg: 'RS256', kid: 'test' }) +
      '.' +
      encode({ iss: issuer, aud: clientId, sub: 'owner', nonce, iat, exp: iat + 60, ...override });
    const signature = sign('RSA-SHA256', Buffer.from(badSignature ? 'wrong' : body), privateKey).toString(
      'base64url',
    );
    return Response.json({ token_type: 'Bearer', access_token: 'test', id_token: body + '.' + signature });
  });
  const destination = '/knowledge/#12345678-1234-1234-1234-123456789abc';
  const { cookie, url } = await client.start({ destination });
  assert.match(cookie, /Secure; HttpOnly; Path=\/; SameSite=Lax/);
  const params = new URL(url).searchParams;
  assert.equal(params.get('scope'), 'openid');
  assert.equal(params.get('code_challenge_method'), 'S256');
  assert.equal(params.get('redirect_uri'), callback);
  assert(!url.includes(options.clientSecret));
  nonce = params.get('nonce')!;
  challenge = params.get('code_challenge')!;
  const returned = new URL(callback + '?code=single-use&state=' + params.get('state'));
  return { client, returned, browser: cookie.split(';')[0], destination };
}

test('verified owner returns to the original note only in the initiating browser', async () => {
  const { client, returned, browser, destination } = await attempt();
  await assert.rejects(client.finish(returned, ''));
  await assert.rejects(client.finish(new URL(callback + '?state=wrong'), browser));
  assert.equal(await client.finish(returned, browser), destination);
  await assert.rejects(client.finish(returned, browser));
});
test('identity, signed claims and issuer must all match', async () => {
  for (const claims of [
    { sub: 'other' },
    { aud: 'other' },
    { iss: 'https://other.example' },
    { nonce: 'wrong' },
    { exp: 10 },
    {},
  ]) {
    const { client, returned, browser } = await attempt(claims, !Object.keys(claims).length);
    await assert.rejects(client.finish(returned, browser));
  }
});
test('expire attempts and refuse unsafe destinations and discovery errors', async (t) => {
  const { client, returned, browser } = await attempt();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.mock.timers.tick(301000);
  await assert.rejects(client.finish(returned, browser));
  assert.throws(() => provider(undefined, options));
  assert.throws(() => provider(origin, { ...options, issuer: 'http://identity.example' }));
  await assert.rejects(client.start({ destination: '//other.example' }));
  await assert.rejects(
    provider(origin, options, async () => new Response(null, { status: 503 })).start({ destination: '/' }),
  );
});
