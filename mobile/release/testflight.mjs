import { execFileSync } from 'node:child_process';
import { createHash, sign } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const bundleId = 'br.com.kodenk.notapf';

function token() {
  const now = Math.floor(Date.now() / 1000);
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = encode({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' });
  const payload = encode({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  const data = header + '.' + payload;
  const signature = sign('sha256', Buffer.from(data), {
    key: Buffer.from(process.env.ASC_KEY_BASE64, 'base64'), dsaEncoding: 'ieee-p1363',
  });
  return data + '.' + signature.toString('base64url');
}

async function request(path, params = {}, body) {
  const url = new URL('https://api.appstoreconnect.apple.com/v1/' + path);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error('App Store Connect ' + path + ' HTTP ' + response.status +
      ' ' + (error.errors?.[0]?.code ?? ''));
  }
  if (response.status !== 204) return (await response.json()).data;
}

function upload(ipa) {
  const { ASC_KEY_ID, ASC_KEY_BASE64, ASC_ISSUER_ID, RUNNER_TEMP, ...env } = process.env;
  const keys = mkdtempSync(join(RUNNER_TEMP, 'notapf-asc-'));
  try {
    writeFileSync(join(keys, 'AuthKey_' + ASC_KEY_ID + '.p8'), Buffer.from(ASC_KEY_BASE64, 'base64'), { mode: 0o600 });
    execFileSync('xcrun', ['altool', '--upload-app', '-f', ipa, '-t', 'ios',
      '--apiKey', ASC_KEY_ID, '--apiIssuer', ASC_ISSUER_ID],
      { stdio: 'inherit', env: { ...env, RUNNER_TEMP, API_PRIVATE_KEYS_DIR: keys }, timeout: 900_000 });
  } finally {
    rmSync(keys, { recursive: true, force: true });
  }
}

export async function distribute({ version, build, group, send, api = request, wait = sleep }) {
  const apps = await api('apps', { 'filter[bundleId]': bundleId });
  if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleId) throw new Error('App do NotaPF não encontrado.');
  const app = apps[0].id;
  const groups = await api('betaGroups', {
    'filter[app]': app, 'filter[name]': group, 'filter[isInternalGroup]': 'true',
    include: 'betaTesters', 'limit[betaTesters]': '1', 'fields[betaTesters]': 'state',
  });
  const target = groups[0];
  if (groups.length !== 1 || target.attributes.name !== group || target.attributes.isInternalGroup !== true) {
    throw new Error('Selecione exatamente um grupo interno do NotaPF.');
  }
  if (!target.relationships?.betaTesters?.data?.length) throw new Error('Grupo interno sem testadores.');

  const findBuild = () => api('builds', {
    'filter[app]': app, 'filter[preReleaseVersion.platform]': 'IOS',
    'filter[preReleaseVersion.version]': version, 'filter[version]': build,
  });
  if ((await findBuild()).length) throw new Error('Build já enviado. Confira o TestFlight antes de repetir.');
  await send();

  let added = false;
  for (let attempt = 0; attempt < 90; attempt++) {
    if (attempt) await wait(20_000);
    const builds = await findBuild();
    if (!builds.length) continue;
    const { id, attributes } = builds[0];
    if (builds.length !== 1 || attributes.version !== build || attributes.expired) {
      throw new Error('Build ambíguo, divergente ou expirado.');
    }
    if (attributes.processingState === 'PROCESSING') continue;
    if (attributes.processingState !== 'VALID' || attributes.buildAudienceType !== 'INTERNAL_ONLY') {
      throw new Error('A Apple não confirmou um build válido e exclusivo para teste interno.');
    }
    const detail = await api('builds/' + id + '/buildBetaDetail');
    const state = detail.attributes.internalBuildState;
    if (state === 'PROCESSING' || state === 'IN_EXPORT_COMPLIANCE_REVIEW') continue;
    if (!['READY_FOR_BETA_TESTING', 'IN_BETA_TESTING'].includes(state)) {
      throw new Error('Verifique o build no App Store Connect. Estado ' + state);
    }
    const linked = await api('betaGroups', { 'filter[app]': app, 'filter[id]': target.id, 'filter[builds]': id });
    if (linked.some(g => g.id === target.id && g.attributes.isInternalGroup === true)) {
      if (state === 'IN_BETA_TESTING') return id;
    } else if (!added) {
      await api('betaGroups/' + target.id + '/relationships/builds', {}, { data: [{ type: 'builds', id }] });
      added = true;
    }
  }
  throw new Error('O TestFlight não confirmou o grupo em 30 minutos. Confira o build antes de reenviar.');
}

if (import.meta.main) {
  const { TESTFLIGHT_GROUP, ASC_KEY_BASE64, ASC_KEY_ID, ASC_ISSUER_ID, RUNNER_TEMP, VERSION, BUILD } = process.env;
  if (!TESTFLIGHT_GROUP || !ASC_KEY_BASE64 || !/^[A-Z0-9]+$/.test(ASC_KEY_ID ?? '') ||
      !ASC_ISSUER_ID || !VERSION || !BUILD) throw new Error('Falta configurar o TestFlight.');
  const ipa = join(RUNNER_TEMP, 'NotaPF.ipa');
  const digest = createHash('sha256').update(readFileSync(ipa)).digest('hex');
  const id = await distribute({
    version: VERSION, build: BUILD, group: TESTFLIGHT_GROUP, send: () => upload(ipa),
  });
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    'TestFlight · grupo interno · ' + VERSION + ' (' + BUILD + ') confirmado. ID ' + id + '\n\nIPA SHA-256 ' + digest + '\n');
}
