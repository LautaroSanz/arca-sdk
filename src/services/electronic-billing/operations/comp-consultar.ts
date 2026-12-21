import type { SoapClient } from "../../../core/soap/client";
import type { CbteTipo, Concepto, DocTipo } from "../types/ids";
import type { Evento, ArcaApiError } from "../types/response";
import { asArray, throwWsfeIfErrors } from "../_helpers";

export interface CompConsultarInput {
  PtoVta: number;
  CbteTipo: CbteTipo;
  CbteNro: number;
}

// Comprobante ya autorizado, tal como lo tiene ARCA. Sirve para recuperar el CAE
// si el proceso se cayó entre la autorización y el guardado local.
export interface CompConsultarResult {
  Concepto: Concepto;
  DocTipo: DocTipo;
  DocNro: number | string;
  CbteDesde: number;
  CbteHasta: number;
  CbteFch: string;
  ImpTotal: number;
  Resultado: string;
  CodAutorizacion: string;
  FchVto: string;
  EmisionTipo: string;
  PtoVta: number;
  CbteTipo: CbteTipo;
  Events: Evento[];
}

interface RawResponse {
  FECompConsultarResult?: {
    ResultGet?: Omit<CompConsultarResult, "Events">;
    Events?: { Evt?: Evento | Evento[] };
    Errors?: { Err?: ArcaApiError | ArcaApiError[] };
  };
}

export async function compConsultar(client: SoapClient, input: CompConsultarInput): Promise<CompConsultarResult> {
  const res = await client.call<RawResponse>("FECompConsultar", {
    FeCompConsReq: { CbteTipo: input.CbteTipo, CbteNro: input.CbteNro, PtoVta: input.PtoVta },
  });
  const wrap = res.FECompConsultarResult;
  if (!wrap) {
    throwWsfeIfErrors([{ Code: 0, Msg: "FECompConsultar: empty response" }], { ...input });
    throw new Error("unreachable");
  }
  throwWsfeIfErrors(asArray(wrap.Errors?.Err), { ...input });
  if (!wrap.ResultGet) {
    throwWsfeIfErrors([{ Code: 0, Msg: "FECompConsultar: sin ResultGet" }], { ...input });
    throw new Error("unreachable");
  }
  return { ...wrap.ResultGet, Events: asArray(wrap.Events?.Evt) };
}
