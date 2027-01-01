import { readFileSync } from 'node:fs';
import * as oidc from 'openid-client';
import { z } from 'zod';

const settings = z.strictObject({
  issuer: z.url({ protocol: /^https$/ }),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  subject: z.string().min(1),
  label: z.string().trim().min(1).max(48).default('OpenID Connect'),
});
export const flowCookie = '__Host-intelli-oidc';
const callback = '/auth/oidc/callback';
const lifetime = 300;
type Attempt = { expires: number; state: string; nonce: string; verifier: string; destination: string };

export function readProvider(origin: string | undefined) {
  try {
    const value = JSON.parse(readFileSync('/run/secrets/oidc', 'utf8'));
    if (JSON.stringify(value) === '{}') return;
    return provider(origin, value);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT')
      console.error('OIDC configuration unavailable. Local sign-in remains enabled.');
  }
}

export function provider(origin: string | undefined, value: unknown, transport?: oidc.CustomFetch) {
  if (!origin || new URL(origin).protocol !== 'https:') throw Error('HTTPS origin required');
  const spec = settings.parse(value);
  const issuer = new URL(spec.issuer);
  if (issuer.username || issuer.password || issuer.search || issuer.hash) throw Error('Invalid issuer');
  const redirect = origin + callback;
  const pending = new Map<string, Attempt>();
  let config: oidc.Configuration | undefined;
  async function discover() {
    if (config) return config;
    const result = await oidc.discovery(
      issuer,
      spec.clientId,
      spec.clientSecret,
      oidc.ClientSecretBasic(spec.clientSecret),
      {
        timeout: 8,
        execute: [oidc.enableNonRepudiationChecks],
        ...(transport && { [oidc.customFetch]: transport }),
      },
    );
    const info = result.serverMetadata();
    if (
      info.issuer !== spec.issuer ||
      !info.authorization_endpoint ||
      new URL(info.authorization_endpoint).protocol !== 'https:' ||
      !info.jwks_uri ||
      !info.token_endpoint
    )
      throw Error('Invalid metadata');
    config = result;
    return result;
  }
  return {
    label: spec.label,
    async start(input: unknown) {
      const { destination } = z
        .strictObject({
          destination: z
            .string()
            .regex(/^\/(?:settings|workspace|goals|knowledge\/?(?:#[a-f0-9-]{32,64})?)?$/),
        })
        .parse(input);
      const client = await discover();
      const verifier = oidc.randomPKCECodeVerifier();
      const state = oidc.randomState(),
        nonce = oidc.randomNonce(),
        browser = oidc.randomState();
      const url = oidc.buildAuthorizationUrl(client, {
        scope: 'openid',
        response_type: 'code',
        redirect_uri: redirect,
        state,
        nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: 'S256',
      });
      for (const [key, entry] of pending) if (entry.expires <= Date.now()) pending.delete(key);
      if (pending.size >= 256) throw Error('Too many attempts');
      pending.set(browser, { state, nonce, verifier, destination, expires: Date.now() + lifetime * 1000 });
      return {
        url: url.href,
        cookie: flowCookie + '=' + browser + '; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=' + lifetime,
      };
    },
    async finish(url: URL, cookies: string) {
      const browser = cookies
        .split(/;\s*/)
        .find((c) => c.startsWith(flowCookie + '='))
        ?.slice(flowCookie.length + 1);
      const entry = browser && pending.get(browser);
      if (
        !browser ||
        !entry ||
        entry.expires <= Date.now() ||
        url.origin + url.pathname !== redirect ||
        url.searchParams.get('state') !== entry.state
      )
        throw Error('Invalid attempt');
      pending.delete(browser);
      const result = await oidc.authorizationCodeGrant(await discover(), url, {
        expectedState: entry.state,
        expectedNonce: entry.nonce,
        pkceCodeVerifier: entry.verifier,
        idTokenExpected: true,
      });
      if (result.claims()?.sub !== spec.subject) throw Error('Invalid identity');
      return entry.destination;
    },
  };
}
