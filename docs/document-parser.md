# Vehicle and Driver Document Parser

The parser lives in [`src/utils/documentParser.ts`](../src/utils/documentParser.ts). It handles text from two supported Brazilian vehicle documents: the CNH (driver's license) and CRLV (vehicle registration and licensing certificate).

## Entry points and supported inputs

- `parseVehicleOrDriverDocument(rawText)` accepts extracted or pasted text. It does not open files, render PDFs, scan QR codes, or run OCR.
- `parseVehicleOrDriverDocumentFromFile(file)` accepts a browser `File` containing a PDF. It extracts PDF text first, tries QR extraction when that text is short, and runs CNH OCR when text-based detection does not identify a CRLV.
- Unsupported or ambiguous documents return `null`. The parser does not modify the database schema.

The returned public types are `ParsedCrlvData` and `ParsedCnhData`. Unavailable fields remain `undefined`; CNH `hasEar` is `null` when it cannot be determined.

## Document detection

Detection normalizes case and accents. Official CNH and CRLV titles take priority. If neither title is found, weighted evidence is used; for example, CNH/MRZ signals and CRLV/RENAVAM signals carry more weight than generic labels such as `VALIDADE`. Conflicting or insufficient evidence is rejected instead of forcing a document type.

CNH category values recognized by the parser are `A`, `B`, `C`, `D`, `E`, `AB`, `AC`, `AD`, and `AE`.

## PDF.js text extraction and layout limitations

PDF.js reads the PDF text layer; it is not OCR. PDFs may have no text layer, incomplete text, or text encoded in a way that cannot be read as expected. Scanned pages therefore may yield little or no PDF.js text.

Text items can be returned in content-stream order, with labels and values in separate blocks. The parser uses each item's X/Y coordinates to sort top-to-bottom and left-to-right, groups nearby baselines into lines, and starts a separate line segment when a large horizontal gap suggests another column. Field extraction also tolerates labels and values appearing on adjacent lines. Empty text items are skipped safely, while non-empty text is not discarded for failing a field-specific pattern.

This layout reconstruction is heuristic. Baseline tolerance and horizontal gaps do not represent semantic columns perfectly; unusual fonts, rotated text, closely spaced columns, or irregular layouts can still put text in an unexpected order. Field extraction depends on the resulting text retaining enough label/value proximity.

The file-text extraction wrapper has a five-second timeout. Slow or unusually large PDFs may therefore return incomplete or empty text and proceed through the available fallback paths.

## CRLV extraction

CRLV fields are extracted only when their labels and expected values are recognized:

- Plate: a value immediately following `PLACA`, in either the traditional `AAA1234` or Mercosul `AAA1A23` shape.
- RENAVAM: 9–11 digits following `RENAVAM`.
- Fabrication and model years: a pair following `ANO FABRICAÇÃO / MODELO`, with model year not earlier than fabrication year and no more than two years later.
- Exercise year: a 2020–2039 year following `EXERCÍCIO`.
- Fuel type: a recognized fuel value following `COMBUSTÍVEL`.
- Brand/model: text following `MARCA/MODELO`, split on `/` or `-`. Known catalog entries are matched exactly first; a unique sufficiently descriptive partial match may be used. Ambiguous or short partial matches are rejected. If no catalog match is confident, the extracted brand/model text is preserved.

The parser extracts a currently labeled plate; it does not map a previous plate to the current plate or infer which of multiple historical plates is current. A value under a label such as `PLACA ANTERIOR` is not supported as a current plate.

The summary contains only extracted fields. Missing values are omitted rather than replaced with a current year or a placeholder. For example, a short input containing only `PLACA ABC1D23` produces a plate-only summary; it does not invent an exercise year or due date.

### Synthetic CRLV example

Input text (all identifiers below are placeholders):

```text
CERTIFICADO DE REGISTRO E LICENCIAMENTO DE VEICULO - DIGITAL
CODIGO RENAVAM
00000000000
PLACA EXERCICIO
ABC1D23 2024
ANO FABRICACAO ANO MODELO
2020 2021
MARCA / MODELO / VERSAO
RENAULT/SANDERO STEPWAY
COR PREDOMINANTE COMBUSTIVEL
PRATA GASOLINA
```

Representative summary:

```text
Placa ABC1D23 | Renavam 00000000000 | Fabricacao 2020 | Modelo 2021 | Exercicio 2024 | Combustivel Gasolina | Marca/Modelo Renault Stepway | Vencimento estimado 31/08/2024
```

This illustrates a digital CRLV title, labels and values on separate lines, fabrication/model years in adjacent columns, and the optional `/VERSAO` suffix. The catalog may resolve `RENAULT/SANDERO STEPWAY` to the catalog's `Renault / Stepway` entry. If a match is not confident, the original parsed text is retained instead.

### Due-date estimate and risk

There is no confirmed CRLV due-date field extraction. When both a labeled plate and exercise year are available, the parser estimates a date from the plate's final digit and the last day of a month. The summary explicitly labels this value `Vencimento estimado`; it is not authoritative. Licensing schedules vary, so users should verify the date with the relevant authority before relying on it. If either input is missing, no due date is returned.

## CNH OCR flow

For file input, the parser:

1. Extracts available text from PDF pages using PDF.js.
2. Attempts QR extraction from page 1 only when extracted text has fewer than 25 characters and the browser provides `BarcodeDetector`. QR render/detection failures are ignored so normal text extraction remains usable.
3. If the file is not identified as a CRLV, or a detected CRLV has no readable current plate, renders page 1 to an offscreen canvas and runs local Portuguese OCR with Tesseract.js. OCR text can also identify the document and supply fields when the PDF text layer is incomplete.
4. Reads a date adjacent to the `VALIDADE` label first, then checks the MRZ. If neither source yields a date, OCR fallback accepts an unlabelled date only when there is exactly one unique valid date. Dates must be real calendar dates; issuance dates are not treated as validity dates.
5. Extracts category and EAR status from the document/OCR text. EAR is positive, negative, or unknown; missing evidence is not treated as a confirmed negative.

MRZ two-digit years are interpreted in the 2000s. OCR can misread digits; if the validity label cannot be read and multiple different dates are present, the parser leaves validity unknown rather than guessing. Always verify OCR-derived values against the document.

OCR failures safely produce no OCR text, allowing parsing to continue with available PDF text or return no result. Worker, PDF, page, and canvas resources are cleaned up after OCR.

### Synthetic CNH example

A searchable text layer or OCR result containing the official title, `CAT. HAB. AB`, and the synthetic MRZ fragment `1234567F3007319BRA` yields a validity date of `31/07/2030` and category `AB`. If the document contains no readable EAR evidence, `hasEar` remains `null` and the summary says `EAR: Nao identificado`; absence is not reported as a confirmed negative.

## Local resources and offline behavior

The OCR pipeline uses same-origin resources stored under `public/`:

- PDF.js worker: `/pdf.worker.min.js`
- Tesseract worker: `/tesseract/worker.min.js`
- Tesseract core and WebAssembly variants: `/tesseract/core/`
- Portuguese trained data: `/tesseract/lang-data/por/4.0.0_best_int/`

The bundled Tesseract worker's default core and language paths are local; OCR does not rely on a CDN or an external fallback. The PWA manifest is `public/manifest.webmanifest`. The exported HTML registers `/sw.js`; `npm run build` generates that service worker and precaches the exported app and public assets, including the OCR resources.

Offline OCR is available after the PWA has been loaded online and service-worker installation and precaching have completed. The app must be served from a secure origin (HTTPS, or localhost for development). If precaching fails or the app is opened before installation completes, the local resources may not yet be available offline. Other app features that use remote services are outside the OCR pipeline and may still require connectivity.
