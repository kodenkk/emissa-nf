// Run with node --env-file=<private environment file> scripts/provision-asaas-webhook.mjs [--apply].
// No checkout, payment or subscription requests. Existing webhooks are never edited.
import { pathToFileURL } from 'node:url';

const events = [
  'CHECKOUT_CREATED',
  'CHECKOUT_EXPIRED',
  'CHECKOUT_CANCELED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_REFUNDED',
  'PAYMENT_CHARGEBACK_REQUESTED',
  'PAYMENT_CHARGEBACK_DISPUTE',
  'SUBSCRIPTION_DELETED',
  'SUBSCRIPTION_INACTIVATED',
];

function check(ok, message) {
  if (!ok) throw new Error(message);
}

export async function provision(env, apply = false, send = fetch) {
  const mode = env.ASAAS_ENVIRONMENT || 'sandbox';
  check(['sandbox', 'production'].includes(mode), 'Ambiente inválido.');
  const live = mode === 'production';
  const key = env.ASAAS_API_KEY;
  const token = env.ASAAS_WEBHOOK_TOKEN;
  const origin = env.ASAAS_API_ORIGIN || env.PUBLIC_API_URL;
  check(
    key?.startsWith(live ? '$aact_prod_' : '$aact_hmlg_'),
    'Falta uma chave do Asaas compatível com o ambiente.',
  );
  check(
    /^[!-~]{32,255}$/.test(token ?? '') && !token.startsWith('$aact_'),
    'Token de webhook inválido.',
  );
  check(
    /^https:\/\/[a-z0-9.-]+$/i.test(origin ?? '') &&
      new URL(origin).origin === origin,
    'Defina a origem HTTPS pública da API da NotaPF.',
  );
  check(
    !live || origin === 'https://emissa-api.kodenk.com.br',
    'Destino inesperado para produção.',
  );
  const url = origin + '/v1/webhooks/asaas';
  const name = 'NotaPF - assinatura (' + mode + ')';
  const api = live
    ? 'https://api.asaas.com/v3/webhooks'
    : 'https://api-sandbox.asaas.com/v3/webhooks';
  const call = (address, init) =>
    send(address, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
  const probe = (headers) =>
    call(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: '{}',
    });
  check(
    (await probe({})).status === 401,
    'O endpoint público precisa recusar entregas sem token com HTTP 401.',
  );
  const response = await probe({ 'asaas-access-token': token });
  check(
    response.status === 200 && (await response.json()).received === true,
    'A API da NotaPF não reconheceu o token.',
  );
  const headers = {
    access_token: key,
    'User-Agent': 'NotaPF/1.0',
    'Content-Type': 'application/json',
  };
  async function asaas(endpoint, options = {}) {
    const result = await call(endpoint, { headers, ...options });
    check(
      result.ok,
      'Asaas respondeu HTTP ' +
        result.status +
        '. Confira o ambiente e as permissões da chave.',
    );
    return result.json();
  }
  const list = await asaas(api + '?limit=100');
  check(
    Array.isArray(list.data) && !list.hasMore,
    'Não foi possível conferir todos os webhooks.',
  );
  const matches = list.data.filter(
    (item) => item.name === name || item.url === url,
  );
  check(
    matches.length <= 1,
    'Há cadastros conflitantes. Nenhum webhook foi alterado.',
  );
  let id = matches[0]?.id;
  if (matches.length === 0) {
    if (!apply)
      return 'Destino validado. Nenhum webhook cadastrado nesta verificação.';
    const email = env.ASAAS_WEBHOOK_EMAIL;
    check(
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email ?? ''),
      'Defina ASAAS_WEBHOOK_EMAIL para os alertas de falha.',
    );
    const created = await asaas(api, {
      method: 'POST',
      body: JSON.stringify({
        name,
        url,
        email,
        authToken: token,
        apiVersion: 3,
        enabled: true,
        interrupted: false,
        sendType: 'SEQUENTIALLY',
        events,
      }),
    });
    id = created.id;
  }
  check(
    typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id),
    'Identificador do webhook ausente.',
  );
  const hook = await asaas(api + '/' + id);
  check(
    hook.url === url &&
      hook.name === name &&
      hook.enabled === true &&
      hook.interrupted === false &&
      hook.apiVersion === 3 &&
      hook.sendType === 'SEQUENTIALLY' &&
      Array.isArray(hook.events) &&
      events.every((event) => hook.events.includes(event)),
    'O cadastro não corresponde à configuração esperada. Revise no Asaas.',
  );
  return (
    'Webhook da NotaPF ativo em ' +
    mode +
    '. Confira a entrega no histórico do Asaas.'
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(await provision(process.env, process.argv.includes('--apply')));
  } catch (err) {
    console.error(
      err instanceof TypeError || err instanceof SyntaxError
        ? 'Falha de conexão ou resposta inválida.'
        : err.message,
    );
    process.exitCode = 1;
  }
}
