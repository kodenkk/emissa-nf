import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { plan } from './plan.mjs';
import { distribute as play } from './play.mjs';
import { distribute as testflight } from './testflight.mjs';

const dispatch = {
  GITHUB_REPOSITORY: 'kodenkk/emissa-nf', GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REF: 'refs/heads/main', RELEASE: '0.1.1+2', TARGET: 'android', MODE: 'validate',
};

test('ação manual valida uma loja sem envio e só distribui com seleção explícita', () => {
  assert.deepEqual(plan(dispatch), { version: '0.1.1', build: '2', send: false, android: true, ios: false });
  assert.deepEqual(plan({ ...dispatch, TARGET: 'ios', MODE: 'distribute' }),
    { version: '0.1.1', build: '2', send: true, android: false, ios: true });
});

test('apenas uma tag específica de mobile aciona as duas lojas', () => {
  const push = { ...dispatch, GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/tags/mobile/v1.2.3+12' };
  assert.deepEqual(plan(push), { version: '1.2.3', build: '12', send: true, android: true, ios: true });
  for (const ref of ['refs/tags/v1.2.3+1', 'refs/heads/main', 'refs/tags/mobile/v1.2.3']) {
    assert.throws(() => plan({ ...push, GITHUB_REF: ref }));
  }
});

test('recusa origem, operação, alvo e versões inválidas', () => {
  for (const override of [
    { GITHUB_REF: 'refs/heads/test' }, { GITHUB_REPOSITORY: 'other/fork' },
    { MODE: 'production' }, { TARGET: 'all' }, { GITHUB_EVENT_NAME: 'pull_request' },
  ]) assert.throws(() => plan({ ...dispatch, ...override }));
  for (const RELEASE of ['1.2', '0.0.0+1', '1.2.3+0', '1.2.3+01', '1.2.3+10000', '1.2.3+1\nsend=true']) {
    assert.throws(() => plan({ ...dispatch, RELEASE }));
  }
});

const aab = Buffer.from('signed bundle');
const sha256 = createHash('sha256').update(aab).digest('hex');
const internal = { track: 'internal', releases: [{ name: '0.1.1 (2)', versionCodes: ['2'], status: 'completed' }] };

function playApi(overrides = {}) {
  const calls = [];
  const replies = {
    'GET /edit/bundles': { bundles: [{ versionCode: 1 }] },
    'POST /edit/bundles?uploadType=media': { versionCode: 2, sha256 },
    'PUT /edit/tracks/internal': internal, 'POST /edit:commit': {},
    'GET /read/tracks/internal': internal, 'DELETE /edit': {}, 'DELETE /read': {},
    ...overrides,
  };
  const api = async (method, path, body) => {
    const key = method + ' ' + path;
    calls.push(key);
    if (key === 'POST ') return { id: calls.length === 1 ? 'edit' : 'read' };
    if (key === 'PUT /edit/tracks/internal') assert.deepEqual(body, internal);
    if (path.includes('uploadType')) assert.equal(body, aab);
    assert.ok(Object.hasOwn(replies, key), key);
    return replies[key];
  };
  return { api, calls };
}

test('Play confere o arquivo recebido, publica só em internal e relê após o commit', async () => {
  const { api, calls } = playApi();
  assert.equal(await play(aab, '0.1.1', '2', api), sha256);
  assert.deepEqual(calls.slice(-4), ['POST /edit:commit', 'POST ', 'GET /read/tracks/internal', 'DELETE /read']);
});

test('Play aborta sem commit em caso de reuso, hash divergente ou faixa incorreta', async () => {
  for (const overrides of [
    { 'GET /edit/bundles': { bundles: [{ versionCode: 2 }] } },
    { 'POST /edit/bundles?uploadType=media': { versionCode: 2, sha256: 'outro' } },
    { 'PUT /edit/tracks/internal': { ...internal, track: 'production' } },
  ]) {
    const { api, calls } = playApi(overrides);
    await assert.rejects(play(aab, '0.1.1', '2', api));
    assert.equal(calls.at(-1), 'DELETE /edit');
    assert.ok(!calls.includes('POST /edit:commit'));
  }
});

test('Play não considera uma faixa vazia após o commit como distribuição confirmada', async () => {
  const { api } = playApi({ 'GET /read/tracks/internal': { track: 'internal', releases: [] } });
  await assert.rejects(play(aab, '0.1.1', '2', api), /não confirmou/);
});

function appleApi({ internal = true, linked = false, state, audience = 'INTERNAL_ONLY', existing = false } = {}) {
  const calls = [];
  const group = {
    id: 'team', attributes: { name: 'Equipe', isInternalGroup: internal },
    relationships: { betaTesters: { data: [{ id: 'tester' }] } },
  };
  let checks = 0;
  const api = async (path, params, body) => {
    calls.push(path);
    switch (path) {
      case 'apps': return [{ id: 'app', attributes: { bundleId: 'br.com.kodenk.notapf' } }];
      case 'betaGroups': return !params['filter[builds]'] || linked ? [group] : [];
      case 'builds':
        assert.equal(params['filter[app]'], 'app');
        assert.equal(params['filter[version]'], '2');
        assert.equal(params['filter[preReleaseVersion.version]'], '0.1.1');
        if (!existing && checks++ === 0) return [];
        return [{ id: 'build', attributes: {
          version: '2', processingState: checks === 2 ? 'PROCESSING' : 'VALID', buildAudienceType: audience,
        } }];
      case 'builds/build/buildBetaDetail':
        return { attributes: { internalBuildState: state ?? (linked ? 'IN_BETA_TESTING' : 'READY_FOR_BETA_TESTING') } };
      case 'betaGroups/team/relationships/builds':
        assert.deepEqual(body, { data: [{ type: 'builds', id: 'build' }] });
        linked = true;
        return;
      default: assert.fail(path);
    }
  };
  const run = () => testflight({
    version: '0.1.1', build: '2', group: 'Equipe', api, send: () => calls.push('upload'), wait: async () => {},
  });
  return { calls, run };
}

test('TestFlight aguarda processamento, associa uma vez e confirma disponibilidade', async () => {
  for (const linked of [true, false]) {
    const { run, calls } = appleApi({ linked });
    assert.equal(await run(), 'build');
    assert.equal(calls.filter(c => c.includes('/relationships/')).length, linked ? 0 : 1);
    assert.equal(calls.at(-1), 'betaGroups');
  }
});

test('TestFlight recusa grupo externo e build duplicado antes de enviar', async () => {
  for (const options of [{ internal: false }, { existing: true }]) {
    const { run, calls } = appleApi(options);
    await assert.rejects(run());
    assert.ok(!calls.includes('upload'));
  }
});

test('TestFlight recusa build público, pendência de conformidade ou tempo esgotado', async () => {
  for (const options of [{ audience: 'APP_STORE_ELIGIBLE' }, { state: 'MISSING_EXPORT_COMPLIANCE' }, { state: 'PROCESSING' }]) {
    const { run, calls } = appleApi(options);
    await assert.rejects(run(), /exclusivo|MISSING_EXPORT_COMPLIANCE|30 minutos/);
    assert.ok(!calls.some(c => c.includes('/relationships/')));
  }
});
