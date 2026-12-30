import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export function plan(env) {
  const tag = env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_REF.startsWith('refs/tags/mobile/v');
  const manual = env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main';
  if (env.GITHUB_REPOSITORY !== 'kodenkk/emissa-nf' || !(manual || tag)) {
    throw new Error('Use a main do NotaPF ou uma tag mobile/v criada a partir dela.');
  }
  const target = tag ? 'both' : env.TARGET;
  if (!['both', 'android', 'ios'].includes(target)) throw new Error('Plataforma inválida.');
  if (manual && !['validate', 'distribute'].includes(env.MODE)) throw new Error('Modo inválido.');

  const input = tag ? env.GITHUB_REF.slice('refs/tags/mobile/v'.length) : env.RELEASE;
  const match = /^((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))\+([1-9]\d{0,3})$/.exec(input);
  if (!match || match[1] === '0.0.0') throw new Error('Use versão+build, por exemplo 0.1.1+2.');
  return {
    version: match[1], build: match[2], send: tag || env.MODE === 'distribute',
    android: target !== 'ios', ios: target !== 'android',
  };
}

if (import.meta.main) {
  const result = plan(process.env);
  execFileSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'refs/remotes/origin/main']);
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (sha !== process.env.GITHUB_SHA) throw new Error('Revisão inesperada.');
  for (const [key, value] of Object.entries(result)) {
    appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n');
  }
  const label = result.send ? 'Distribuição interna' : 'Validação sem envio';
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '### ' + label + ' · NotaPF ' + result.version + ' (' + result.build + ')\n\nCommit ' + sha + '\n');
}
