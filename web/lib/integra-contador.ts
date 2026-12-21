import { request, unwrap } from "./api";

export type IntegraConfig =
  | { state: "empty" }
  | { state: "managed"; mine: boolean }
  | {
      state: "saved";
      revision: string;
      mine: boolean;
      expired: boolean;
      cpfEnd: string;
      contractor: string;
      certificateUntil: string;
      checkedAt: string | null;
      dctfUntil: string | null;
      grantChecked: boolean;
      dctfEnabled: boolean;
    };

const path = (id: string) => "/companies/" + encodeURIComponent(id) + "/integra-contador";
async function call(url: string, options: RequestInit) {
  return unwrap(await request<{ data: IntegraConfig }>(url, options));
}
export const integraApi = {
  get: (id: string, signal: AbortSignal) => call(path(id), { signal }),
  save: (
    id: string,
    values: {
      cpf: string;
      contractor: string;
      consumerKey: string;
      consumerSecret: string;
      pfx: string;
      passphrase: string;
      revision: string;
      confirmLive: boolean;
    },
  ) => call(path(id), { method: "PUT", body: JSON.stringify(values) }),
  check: (id: string, revision: string) =>
    call(path(id) + "/" + encodeURIComponent(revision) + "/check", { method: "POST" }),
  remove: (id: string, revision: string) =>
    call(path(id) + "/" + encodeURIComponent(revision), { method: "DELETE" }),
};

export function readPfx(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reader.onabort = () => reject(new Error());
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}
