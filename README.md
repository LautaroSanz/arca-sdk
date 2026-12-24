# arca-sdk

[![npm](https://img.shields.io/npm/v/@lautarosanz/arca-sdk)](https://www.npmjs.com/package/@lautarosanz/arca-sdk) ![node](https://img.shields.io/badge/node-%3E%3D20-339933) ![license](https://img.shields.io/badge/license-MIT-blue)

SDK TypeScript para los web services de ARCA (ex-AFIP). Se conecta directo a los endpoints oficiales, sin proxies, sin servicios intermedios y sin pagar por comprobante.

```bash
npm install @lautarosanz/arca-sdk
```

- **WSAA**: firma PKCS#7 y cache del ticket de acceso (12 h).
- **Factura electrónica (WSFEv1)**: CAE, último comprobante, consulta de comprobantes y catálogos.
- **WSMTXCA** (factura con detalle) y **WSCDC** (constatación de comprobantes).
- Storage del ticket pluggable (memoria y filesystem de fábrica), homologación y producción.
- Funciona en serverless: los WSDL se pueden inyectar inline para evitar el arranque en frío.

Documentación detallada: [`ARCA SDK - Index.md`](./ARCA%20SDK%20-%20Index.md).

## Alcance (v0.1.0, base)

- Autenticacion WSAA (firma PKCS#7, loginCms, cache de ticket 12h)
- Cliente SOAP generico con Auth Proxy que inyecta Token/Sign/Cuit
- WSFEv1 completo:
  - `FEDummy` (healthcheck)
  - `FECAESolicitar` (emision de CAE)
  - `FECompUltimoAutorizado` (ultimo comprobante emitido)
  - `FEParamGet*` (catalogos de tipos, monedas, cotizacion)
- Storage pluggable: memoria y filesystem de fabrica
- Ambientes homologacion y produccion

## Requisitos

- Node >= 20
- pnpm >= 9 (recomendado; corepack lo activa)
- Certificado X.509 + clave privada emitidos por ARCA

## Setup

```bash
pnpm install
pnpm run build
```

## Uso basico

```typescript
import { Arca } from "@lautarosanz/arca-sdk";
import { readFileSync } from "node:fs";

const arca = new Arca({
  cuit: "20XXXXXXXX9",
  cert: readFileSync("./cert.pem", "utf8"),
  key: readFileSync("./key.pem", "utf8"),
  environment: "testing",
});

// Healthcheck (no requiere ticket)
const status = await arca.electronicBilling.dummy();
console.log(status); // { AppServer: "OK", DbServer: "OK", AuthServer: "OK" }

// Ultimo comprobante autorizado
const last = await arca.electronicBilling.lastAuthorized({
  PtoVta: 1,
  CbteTipo: 6, // Factura B
});
console.log(last.CbteNro);

// Emitir factura
const result = await arca.electronicBilling.createInvoice({
  FeCabReq: { CantReg: 1, PtoVta: 1, CbteTipo: 6 },
  FeDetReq: [
    {
      Concepto: 1,
      DocTipo: 96,
      DocNro: 12345678,
      CbteDesde: last.CbteNro + 1,
      CbteHasta: last.CbteNro + 1,
      CbteFch: "20260419",
      ImpTotal: 121,
      ImpTotConc: 0,
      ImpNeto: 100,
      ImpOpEx: 0,
      ImpTrib: 0,
      ImpIVA: 21,
      MonId: "PES",
      MonCotiz: 1,
      Iva: { AlicIva: [{ Id: 5, BaseImp: 100, Importe: 21 }] },
    },
  ],
});
console.log(result.FeDetResp[0].CAE);
```

## WSDLs embebidos (serverless / cold-start)

Por default el SDK fetchea el WSDL de cada servicio al primer uso (`${endpoint}?WSDL`). En serverless o ambientes con egress restringido conviene precargarlos:

```typescript
import { Arca, fetchWsdls } from "@lautarosanz/arca-sdk";

// Una vez por proceso/contenedor
const wsdls = await fetchWsdls("production");

const arca = new Arca({
  cuit,
  cert,
  key,
  environment: "production",
  wsdls,
});
```

El objeto `wsdls` es `Partial<Record<ServiceWsdlKey, string>>` — podes pasar solo los servicios que usas.

## Storage persistente

Por default el ticket se cachea en memoria. Para persistir en disco:

```typescript
import { Arca, FsTicketStorage } from "@lautarosanz/arca-sdk";

const arca = new Arca({
  cuit: "...",
  cert,
  key,
  environment: "testing",
  storage: new FsTicketStorage({ dir: "./.arca-tickets" }),
});
```

O implementa `TicketStorage` para enchufar Redis, DynamoDB, etc.

## Manejo de errores

Toda excepcion lanzada por el SDK es instancia de `ArcaError`:

```typescript
import { Arca, WsfeError, DuplicateInvoiceError } from "@lautarosanz/arca-sdk";

try {
  await arca.electronicBilling.createInvoice(input);
} catch (err) {
  if (err instanceof DuplicateInvoiceError) {
    console.log("Ya autorizado, CAE:", err.existingCae);
  } else if (err instanceof WsfeError) {
    console.log("Error WSFEv1:", err.code, err.message);
  } else {
    throw err;
  }
}
```

## Scripts

```bash
pnpm run build       # dual ESM + CJS con tipos
pnpm run test        # vitest run
pnpm run test:watch  # vitest watch
pnpm run typecheck   # tsc --noEmit
pnpm run lint        # eslint
pnpm run format      # prettier
pnpm run smoke       # valida conectividad con ARCA (4 dummy endpoints)
```

### Smoke test

`pnpm run smoke` llama los 4 endpoints dummy (FEDummy, FEXDummy, WSMTXCA dummy, ComprobanteDummy). No requiere certificados — los dummies no usan auth. Sirve para verificar que:

- Los endpoints de ARCA homologacion estan alcanzables
- El SDK puede parsear las respuestas
- La infraestructura SOAP + WSDL funciona

Env vars opcionales: `ARCA_ENV` (`testing` | `production`, default `testing`), `ARCA_CUIT` (dummy para construir el objeto).

## Estructura

```
src/
  config/             # endpoints por ambiente
  core/
    crypto/           # firma PKCS#7 (node-forge)
    errors/           # jerarquia de errores del SDK
    logging/          # Logger interface
    soap/             # SoapClient + Auth Proxy
    storage/          # TicketStorage + adaptadores
    wsaa/             # WsaaClient, TRA, NTP, AccessTicket
  services/
    electronic-billing/    # WSFEv1
  index.ts            # fachada publica (Arca class)
```

## Roadmap

Ver [Ejes/Roadmap.md](./Ejes/Roadmap.md) para fases futuras (Padron, WSFEXv1, WSMTXCA).

## Licencia

UNLICENSED — uso interno.
