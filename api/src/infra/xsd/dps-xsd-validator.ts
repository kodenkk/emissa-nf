import { dirname, join } from 'node:path';
import type { XsdViolation } from 'open-nfse';
import { XmllintPool, type XsdJobResult } from './xmllint-pool';

export type DpsXsdLayout = 'nt004' | 'nt009';

export interface DpsXsdResult {
  readonly valid: boolean;
  readonly violations: readonly XsdViolation[];
}

/** Main DPS schema of each layout's bundle (versão 1.01 no nt004, 1.02 no nt009). */
const DPS_SCHEMA_FILE: Record<DpsXsdLayout, string> = {
  nt004: 'DPS_v1.01.xsd',
  nt009: 'DPS_v1.02.xsd',
};

interface SchemaFile {
  readonly fileName: string;
  readonly contents: string;
}

let bundled: Readonly<Record<DpsXsdLayout, readonly SchemaFile[]>> | undefined;

/**
 * The SDK ships its XSD bundles inside the build (`RTC_SCHEMAS`), not as files. That module
 * is internal to the package (not in `exports`), so it is loaded by path, once.
 */
function schemasFor(layout: DpsXsdLayout): readonly SchemaFile[] {
  if (!bundled) {
    const file = join(
      dirname(require.resolve('open-nfse/package.json')),
      'dist',
      'nfse',
      '_rtc-schemas.generated.js',
    );
    // Node's own require, also under Jest (an ESM module without top-level await loads
    // synchronously), the same way test/__mocks__/open-nfse.ts reaches the SDK.
    const nativeRequire = process
      .getBuiltinModule('module')
      .createRequire(__filename);
    const loaded = nativeRequire(file) as {
      RTC_SCHEMAS: Record<DpsXsdLayout, readonly SchemaFile[]>;
    };
    bundled = loaded.RTC_SCHEMAS;
  }
  const files = bundled[layout];
  if (!files) throw new Error(`No XSD bundle for DPS layout ${layout}`);
  return files;
}

let sharedPool: XmllintPool | undefined;

function pool(): XmllintPool {
  sharedPool ??= new XmllintPool({
    size: Number(process.env.XSD_WORKERS) || undefined,
  });
  return sharedPool;
}

/** Stops the shared validator threads (tests and shutdown). */
export async function closeDpsXsdValidator(): Promise<void> {
  const current = sharedPool;
  sharedPool = undefined;
  await current?.close();
}

/**
 * Checks a DPS against the national XSD. Same answer as the SDK's `validateDpsXml` with
 * `throwOnInvalid: false`, but on long-lived worker threads: no new thread and no WebAssembly
 * compile per note.
 */
export async function validateDpsXmlShared(
  xml: string,
  layout: DpsXsdLayout = 'nt004',
  xsdPool: XmllintPool = pool(),
): Promise<DpsXsdResult> {
  const files = schemasFor(layout);
  const main = files.find((file) => file.fileName === DPS_SCHEMA_FILE[layout]);
  if (!main)
    throw new Error(
      `Schema ${DPS_SCHEMA_FILE[layout]} is missing for ${layout}`,
    );
  const result: XsdJobResult = await xsdPool.validate({
    xml: { fileName: 'dps.xml', contents: xml },
    schema: main,
    preload: files.filter((file) => file !== main),
  });
  return {
    valid: result.valid,
    violations: result.violations.map((violation) => ({
      message: violation.message || 'violação desconhecida',
      ...(violation.line === undefined ? {} : { line: violation.line }),
    })),
  };
}
