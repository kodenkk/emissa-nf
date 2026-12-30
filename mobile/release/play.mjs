import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const path = '/androidpublisher/v3/applications/br.com.kodenk.notapf/edits';
const internal = '/tracks/internal';

async function request(method, resource, body) {
  const upload = Buffer.isBuffer(body);
  const url = 'https://androidpublisher.googleapis.com' + (upload ? '/upload' : '') + path + resource;
  const response = await fetch(url, {
    method, redirect: 'error', signal: AbortSignal.timeout(upload ? 240_000 : 30_000),
    headers: {
      Authorization: 'Bearer ' + process.env.PLAY_TOKEN,
      'Content-Type': upload ? 'application/octet-stream' : 'application/json',
    },
    body: upload ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const reason = error.error?.errors?.[0]?.reason ?? error.error?.status;
    throw new Error('Google Play ' + method + ' ' + resource + ' HTTP ' + response.status +
      (reason ? ' (' + reason + ')' : ''));
  }
  if (method !== 'DELETE') return response.json();
}

function confirm(track, code) {
  if (track.track !== 'internal' || !track.releases?.some(release =>
    release.status === 'completed' && release.versionCodes?.includes(code))) {
    throw new Error('A Play não confirmou o build ' + code + ' na faixa interna.');
  }
}

export async function distribute(bundle, version, code, api = request) {
  const sha256 = createHash('sha256').update(bundle).digest('hex');
  const discard = async id => {
    try { await api('DELETE', '/' + id); }
    catch { console.warn('Não foi possível descartar a edição. Confira o Play Console.'); }
  };
  const edit = await api('POST', '', {});
  const base = '/' + edit.id;
  try {
    const { bundles = [] } = await api('GET', base + '/bundles');
    if (bundles.some(b => Number(b.versionCode) >= Number(code))) {
      throw new Error('Já existe um AAB com esse número ou superior. Confira a faixa antes de repetir.');
    }
    const uploaded = await api('POST', base + '/bundles?uploadType=media', bundle);
    if (String(uploaded.versionCode) !== code || uploaded.sha256?.toLowerCase() !== sha256) {
      throw new Error('A Play recebeu um pacote ou build diferente.');
    }
    const track = await api('PUT', base + internal, {
      track: 'internal',
      releases: [{ name: version + ' (' + code + ')', versionCodes: [code], status: 'completed' }],
    });
    confirm(track, code);
    await api('POST', base + ':commit');
  } catch (error) {
    await discard(edit.id);
    throw error;
  }

  // A nova edição lê o estado persistido, independente da resposta ao PUT.
  const check = await api('POST', '', {});
  try {
    confirm(await api('GET', '/' + check.id + internal), code);
  } finally {
    await discard(check.id);
  }
  return sha256;
}

if (import.meta.main) {
  const { PLAY_TOKEN, RUNNER_TEMP, VERSION, BUILD, GITHUB_STEP_SUMMARY } = process.env;
  if (!PLAY_TOKEN || !VERSION || !BUILD) throw new Error('Falta token, versão ou build.');
  const digest = await distribute(readFileSync(join(RUNNER_TEMP, 'NotaPF.aab')), VERSION, BUILD);
  appendFileSync(GITHUB_STEP_SUMMARY,
    'Google Play · internal · ' + VERSION + ' (' + BUILD + ') confirmado.\n\nAAB SHA-256 ' + digest + '\n');
}
