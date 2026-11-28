# Contracte de l'API

Aquest document és la font canònica del contracte HTTP entre el frontend React, el backend FastAPI i els algoritmes de visió. L'API combina dades sintètiques, validació manual del flanc i algoritmes experimentals, sense canviar les rutes ni la forma principal de les respostes.

## Estat del contracte

- **Implementat per a l'MVP:** les rutes de l'apartat [Resum d'endpoints](#resum-dendpoints).
- **Experimental:** la profunditat es calcula amb la sonda de colors a partir de tres fotografies ordenades.
- **Flanc:** l'entrada manual valida les dades introduïdes; l'anàlisi de foto és simulada per defecte i es pot activar experimentalment amb Gemini.
- **Simulat actualment:** danys i informe.
- **Desenvolupament:** `GET /api/mock/inspection` continuarà disponible per construir i provar el frontend.
- **No definit:** no hi ha cap contracte HTTP per iniciar una inspecció, desar correccions manuals o generar un informe.
- **Canvi coordinat:** qualsevol canvi incompatible requereix acord entre els responsables de frontend i backend.

Fonts executables del contracte:

- Models: [`backend/app/contracts.py`](../backend/app/contracts.py)
- Exemple complet: [`backend/app/fixtures/inspection.json`](../backend/app/fixtures/inspection.json)
- Implementació HTTP: [`backend/app/main.py`](../backend/app/main.py)
- Proves: [`backend/tests/test_api.py`](../backend/tests/test_api.py)

## Base URL i formats

En desenvolupament:

```text
http://127.0.0.1:8000
```

- Les respostes són `application/json`.
- Les imatges i vídeos s'envien com a `multipart/form-data`.
- `mock: true` significa que el resultat és sintètic i no prové d'un algoritme real.
- Quan un algoritme real substitueixi el mock, retornarà `mock: false` mantenint el mateix objecte `result`.
- Els exemples mostren noms de fitxer habituals, però Starlette permet que `UploadFile.filename` sigui nul. Per tant, `filename` té tipus `string | null` i cada element de `filenames` té tipus `string | null`.

## Resum d'endpoints

| Mètode | Ruta | Ús |
| --- | --- | --- |
| `GET` | `/api/health` | Comprovar que el backend està disponible. |
| `GET` | `/api/mock/inspection` | Obtenir una inspecció sintètica completa per al frontend. |
| `POST` | `/api/analyze/sidewall` | Analitzar una fotografia del flanc. |
| `POST` | `/api/analyze/sidewall/manual` | Validar una transcripció o una correcció del flanc. |
| `POST` | `/api/analyze/tread` | Analitzar tres fotografies ordenades del dibuix. |
| `POST` | `/api/analyze/damages` | Analitzar una imatge o vídeo de la volta de 360°. |

## Salut del servei

### `GET /api/health`

Resposta actual:

```json
{
  "status": "ok",
  "mock": true
}
```

## Inspecció completa de desenvolupament

### `GET /api/mock/inspection`

Retorna un objecte complet amb:

```text
mock
vehicle
inspection
tires[]
damages[]
report
```

És una fixture sintètica de desenvolupament: no crea ni persisteix una inspecció i el bloc `report` no prové d'un endpoint de generació d'informes.

El bloc del vehicle inclou:

```json
{
  "vehicle": {
    "plate": "0000-XXX",
    "make": "SEAT",
    "model": "León",
    "color": "Blanc",
    "mileage_km": 84210
  },
  "inspection": {
    "id": "demo-rodi-001",
    "created_at": "2026-11-28T12:30:00+01:00",
    "status": "completed"
  }
}
```

La matrícula de l'exemple és fictícia. Les matrícules reals es tracten com a dades privades.

## Anàlisi del flanc

### `POST /api/analyze/sidewall`

Entrada `multipart/form-data`:

| Camp | Tipus | Restricció |
| --- | --- | --- |
| `file` | fitxer | Una imatge. |

Exemple:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze/sidewall \
  -F "file=@sidewall.jpg"
```

Resposta:

```json
{
  "mock": true,
  "filename": "sidewall.jpg",
  "result": {
    "width_mm": 205,
    "aspect_ratio": 55,
    "construction": "R",
    "rim_inches": 16,
    "load_index": 91,
    "load_kg": 615,
    "speed_index": "V",
    "speed_kmh": 240,
    "dot_week": 34,
    "dot_year": 2023,
    "confidence": 0.96
  }
}
```

`filename` té tipus `string | null`. El valor de l'exemple representa una pujada amb nom de fitxer.

Amb Gemini activat, una lectura completa retorna els mateixos camps amb `mock: false`. El valor `confidence: 0.0` indica que encara no hi ha una confiança calibrada.

### `POST /api/analyze/sidewall/manual`

Accepta un objecte JSON amb `filename` opcional, `transcript` opcional i `values` opcional. El mapa `values` conté textos per als camps `width_mm`, `aspect_ratio`, `construction`, `rim_inches`, `load_index`, `speed_index` i `dot_date`. Els valors introduïts tenen prioritat sobre els de la transcripció. Un resultat complet té el mateix format que l'anàlisi de foto amb `mock: false`.

Quan qualsevol de les dues rutes necessita correccions, retorna `422` amb `detail.code: SIDEWALL_CORRECTION_REQUIRED`, `detail.message`, `detail.readable_values` i `detail.fields` (objectes amb `field` i `message`). Mostra els valors fiables al formulari i envia'ls amb els camps corregits a `/api/analyze/sidewall/manual`. El servidor valida tota la informació i recalcula els equivalents de càrrega i velocitat.

La ruta de foto pot retornar `413` amb `SIDEWALL_IMAGE_TOO_LARGE` o `503` amb `SIDEWALL_ANALYSIS_UNAVAILABLE`. En cas de `503`, es pot repetir la captura o continuar amb l'entrada manual.

## Anàlisi de profunditat

### `POST /api/analyze/tread`

Entrada `multipart/form-data`:

| Camp | Tipus | Restricció |
| --- | --- | --- |
| `files` | llista de fitxers | Exactament tres imatges en ordre `inner`, `center`, `outer`. Repetir el camp per cada imatge. |

Exemple:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze/tread \
  -F "files=@inner.jpg" \
  -F "files=@center.jpg" \
  -F "files=@outer.jpg"
```

Exemple des del frontend React/Vite:

```typescript
const formData = new FormData();
formData.append("files", innerPhoto);
formData.append("files", centerPhoto);
formData.append("files", outerPhoto);

const response = await fetch(
  `${import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000"}/api/analyze/tread`,
  { method: "POST", body: formData },
);
const payload = await response.json();

if (!response.ok) {
  throw new Error(payload.detail?.message ?? "Tread analysis failed");
}
```

No s'ha d'establir manualment `Content-Type`: el navegador afegeix el `boundary` del `multipart/form-data`.

Resposta:

```json
{
  "mock": false,
  "filenames": ["inner.jpg", "center.jpg", "outer.jpg"],
  "result": {
    "inner_mm": 4.75,
    "center_mm": 5.25,
    "outer_mm": 4.25,
    "minimum_mm": 4.25,
    "status": "ok",
    "confidence": 0.91
  }
}
```

`filenames` té tipus `Array<string | null>`. Cada posició correspon al fitxer rebut en la mateixa posició.

Valors possibles de `status`:

```text
illegal | replace | plan | ok
```

La classificació global es calcula amb la profunditat mínima de les tres zones. El comportament exacte a `4,0 mm` continua pendent de confirmació; si es produeix aquesta frontera, l'API retorna `409 TREAD_CLASSIFICATION_PENDING` en lloc d'inventar una categoria.

## Anàlisi de danys

### `POST /api/analyze/damages`

Entrada `multipart/form-data`:

| Camp | Tipus | Restricció |
| --- | --- | --- |
| `file` | fitxer | Una imatge o un vídeo. |

Exemple:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze/damages \
  -F "file=@walkaround.mp4"
```

Resposta:

```json
{
  "mock": true,
  "filename": "walkaround.mp4",
  "result": [
    {
      "id": "damage-001",
      "damage_type": "scratch",
      "location": "front_bumper",
      "severity": "low",
      "description": "Ratllada superficial al para-xocs davanter.",
      "evidence_available": true,
      "confidence": 0.87
    }
  ]
}
```

`filename` té tipus `string | null`. El valor de l'exemple representa una pujada amb nom de fitxer.

## Errors

Tipus de fitxer no admès (`415`):

```json
{
  "detail": {
    "code": "UNSUPPORTED_MEDIA_TYPE",
    "message": "Upload an image."
  }
}
```

Nombre incorrecte d'imatges del dibuix (`422`):

```json
{
  "detail": {
    "code": "INVALID_IMAGE_COUNT",
    "message": "Upload exactly three tread images in inner, center, outer order."
  }
}
```

Sonda no detectada (`422`):

```json
{
  "detail": {
    "code": "TREAD_ANALYSIS_FAILED",
    "message": "No readable calibrated probe found; capture a tighter, well-lit image."
  }
}
```

Fitxer declarat com a imatge però no descodificable (`422`):

```json
{
  "detail": {
    "code": "INVALID_TREAD_IMAGE",
    "message": "image_bytes are not a supported image"
  }
}
```

## Integració dels algoritmes

Els responsables dels algoritmes han de conservar les respostes documentades i substituir només la font del resultat:

```python
analyze_sidewall(image) -> SidewallResult
measure_tread(images) -> TreadResult
detect_damages(image_or_video) -> list[DamageResult]
```

Regles d'integració:

1. No canviar una ruta o camp compartit sense avisar l'equip de frontend.
2. Retornar els models de `backend/app/contracts.py`.
3. Marcar el resultat real amb `mock: false`.
4. Mantenir els errors HTTP documentats.
5. Afegir o actualitzar proves abans d'integrar.

## Operacions sense contracte HTTP

L'API actual no defineix endpoints per:

- iniciar o crear una inspecció;
- desar correccions manuals;
- generar o regenerar l'informe.

El frontend no ha d'inventar aquestes rutes. Mentre no es resolgui `Q-17`, una correcció aplicada només a l'estat del frontend no es pot considerar desada al backend. Qualsevol persistència o nou endpoint necessita una decisió coordinada i una actualització prèvia d'aquest contracte. Les decisions pendents es registren a [requirements.md](requirements.md#decisions-internes-pendents-del-contracte).

## Fora de l'abast actual

- Persistència en SQLite o PostgreSQL: encara no implementada.
- Autenticació i usuaris.
- Emmagatzematge permanent d'imatges o vídeos.
- Generació de PDF.
- Comparació d'entrada i sortida del vehicle.

Aquestes funcionalitats no poden alterar el contracte dels endpoints d'anàlisi sense una necessitat demostrada.
