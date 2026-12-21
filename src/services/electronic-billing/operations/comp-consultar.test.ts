import { describe, it, expect, vi } from "vitest";
import type { SoapClient } from "../../../core/soap/client";
import { compConsultar } from "./comp-consultar";
import { WsfeError } from "../../../core/errors/wsn";

function makeClient(response: unknown) {
  const call = vi.fn(async () => response);
  return { client: { call: call as unknown as SoapClient["call"] }, call };
}

describe("compConsultar (FECompConsultar)", () => {
  it("devuelve el comprobante con su CAE", async () => {
    const { client, call } = makeClient({
      FECompConsultarResult: {
        ResultGet: { Concepto: 2, DocTipo: 99, DocNro: 0, CbteDesde: 7, CbteHasta: 7, CbteFch: "20261221", ImpTotal: 18000,
          Resultado: "A", CodAutorizacion: "76123456789012", FchVto: "20261231", EmisionTipo: "CAE", PtoVta: 2, CbteTipo: 11 },
      },
    });
    const r = await compConsultar(client, { PtoVta: 2, CbteTipo: 11, CbteNro: 7 });
    expect(r.CodAutorizacion).toBe("76123456789012");
    expect(r.Events).toEqual([]);
    expect(call).toHaveBeenCalledWith("FECompConsultar", { FeCompConsReq: { CbteTipo: 11, CbteNro: 7, PtoVta: 2 } });
  });

  it("propaga el error de ARCA (comprobante inexistente)", async () => {
    const { client } = makeClient({ FECompConsultarResult: { Errors: { Err: { Code: 602, Msg: "No existen datos" } } } });
    await expect(compConsultar(client, { PtoVta: 2, CbteTipo: 11, CbteNro: 99 })).rejects.toBeInstanceOf(WsfeError);
  });

  it("falla con respuesta vacía o sin ResultGet", async () => {
    await expect(compConsultar(makeClient({}).client, { PtoVta: 1, CbteTipo: 11, CbteNro: 1 })).rejects.toBeInstanceOf(WsfeError);
    await expect(compConsultar(makeClient({ FECompConsultarResult: {} }).client, { PtoVta: 1, CbteTipo: 11, CbteNro: 1 })).rejects.toBeInstanceOf(WsfeError);
  });
});
