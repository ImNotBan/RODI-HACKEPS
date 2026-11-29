# Contracte de l'API

Aquest document és la font canònica del contracte HTTP entre el frontend React, el backend FastAPI i els algoritmes de visió. L'API combina dades sintètiques, validació manual del flanc i algoritmes experimentals, sense canviar les rutes ni la forma principal de les respostes.

## Estat del contracte

- **Implementat per a l'MVP:** les rutes de l'apartat [Resum d'endpoints](#resum-dendpoints).
- **Experimental:** la profunditat interior, central i exterior es calcula a partir de tres fotografies, cadascuna amb una moneda d'1 € inserida verticalment al solc.
- **Flanc:** l'entrada manual valida les dades introduïdes; l'anàlisi de foto és simulada per defecte i es pot activar experimentalment amb Gemini.
- **Danys:** simulats per defecte; l'anàlisi experimental de vídeo es pot activar amb Gemini i retorna evidència local.
- **Informe:** la ruta de danys genera un resum prudent; l'informe complet de la inspecció continua sent sintètic.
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
| `POST` | `/api/analyze/plate` | Lectura de matrícula amb OCR local, només en memòria. |
| `POST` | `/api/analyze/sidewall` | Analitzar una fotografia del flanc. |
| `POST` | `/api/analyze/sidewall/manual` | Validar una transcripció o una correcció del flanc. |
| `POST` | `/api/analyze/tread` | Mesurar les zones interior, central i exterior amb tres fotografies amb moneda d'1 €. |
| `POST` | `/api/analyze/damages` | Analitzar el vídeo de la volta de 360° o obtenir el mock per defecte. |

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
    "plate": "4827 KLM",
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

## Lectura de matrícula

### `POST /api/analyze/plate`

Entrada `multipart/form-data` amb un únic fitxer `image` de tipus `image/*`.
Límit del cos multipart complet: 16 MB (inclou les capçaleres multipart).

```json
{ "plate": "4827KLM", "confidence": 0.93, "mock": false }
```

`plate` és `string | null` (format espanyol actual, sense espais), `confidence` és un nombre
entre 0 i 1 i `mock` és `boolean`:

- `mock: false`: OCR local (OpenCV DNN: detecció de text PP-OCRv3 + reconeixement CRNN, models
  d'OpenCV Zoo, Apache-2.0). Si no es troba cap matrícula espanyola vàlida, o la imatge no es pot
  descodificar o és buida, `plate` és `null` i `confidence` és `0`.
- `mock: true`: el servidor no té els models (`python -m scripts.download_plate_models` des de
  `backend/`; la imatge Docker ja els inclou). Retorna `plate: null` i la UI demana escriure-la.

La lectura omple el camp perquè el treballador la revisi i la pugui corregir (FR-09). Si les
lectures alternatives no coincideixen, la confiança baixa per sota de `0.8` i la UI avisa de
«Confiança baixa». Precisió orientativa amb plaques sintètiques: ~80 % de lectures exactes; la
resta torna `null` o queda marcada per revisar.

Errors: `413 PLATE_IMAGE_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE` i
`422 INVALID_PLATE_IMAGE` (camp absent o multipart incorrecte).
Tots permeten reintentar o escriure a mà.

Privacitat (SEC-02/03): recepció limitada i processament en memòria, sense
fitxers al disc ni serveis externs, independentment de la configuració Gemini.
Només es llegeixen del disc els dos fitxers públics dels models (`backend/models/`, ignorats per
Git). `backend/app/vision/plate.py::recognize_plate(image: bytes)` és independent de FastAPI.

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
| `files` | llista de fitxers | Exactament tres imatges, de 15 MB com a màxim cadascuna, en ordre `inner`, `center`, `outer`; cada imatge mostra una moneda d'1 € vertical inserida al solc corresponent. Repetir el camp per cada imatge. |

Exemple:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze/tread \
  -F "files=@inner-coin.jpg" \
  -F "files=@center-coin.jpg" \
  -F "files=@outer-coin.jpg"
```

Exemple des del frontend React/Vite:

```typescript
const formData = new FormData();
formData.append("files", innerPhoto);
formData.append("files", centerPhoto);
formData.append("files", outerPhoto);

const response = await fetch("/api/analyze/tread", {
  method: "POST",
  body: formData,
});
const payload = await response.json();

if (!response.ok) {
  throw new Error(payload.detail?.message ?? "Tread analysis failed");
}
```

No s'ha d'establir manualment `Content-Type`: el navegador afegeix el `boundary` del `multipart/form-data`. El frontend usa sempre rutes relatives `/api/...`; en desenvolupament, Vite les redirigeix al backend i evita problemes de CORS, HTTPS o `127.0.0.1` des d'un mòbil.

Resposta:

```json
{
  "mock": false,
  "filenames": ["inner-coin.jpg", "center-coin.jpg", "outer-coin.jpg"],
  "result": {
    "inner_mm": 4.25,
    "center_mm": 3.75,
    "outer_mm": 2.75,
    "minimum_mm": 2.75,
    "status": "replace",
    "confidence": 0.82,
    "failed_zones": {}
  }
}
```

`filenames` té tipus `Array<string | null>`. Cada posició correspon al fitxer rebut en ordre interior, centre i exterior. `minimum_mm` és el mínim de les mesures; `confidence` és la menor confiança de les deteccions.

Resultat parcial: si alguna zona es pot llegir però una altra no, la resposta continua sent `200`. La zona no llegida val `null` i `failed_zones` en dona el motiu (`{ "inner": "Tread surface edge is not visible on both sides of the coin." }`). `minimum_mm`, `status` i `confidence` corresponen només a les zones mesurades, de manera que l'estat és, com a mínim, el que indiquen. El frontend mostra les zones mesurades i demana repetir o entrar a mà les que falten; l'estat final no es calcula fins que hi són les tres. Només si no es pot llegir cap zona es retorna l'error `TREAD_ANALYSIS_FAILED`.

Valors possibles de `status`:

```text
illegal | replace | plan | ok
```

El contracte intern de l'MVP aplica el semàfor a `minimum_mm`: menys de `1,6` és `illegal`, de `1,6` fins a menys de `3,0` és `replace`, de `3,0` fins a menys de `4,0` és `plan`, i `4,0` o més és `ok`. Aquesta decisió executable no resol la pregunta oficial `Q-06` de [requirements.md](requirements.md).

## Anàlisi de danys

### `POST /api/analyze/damages`

Entrada `multipart/form-data`:

| Camp | Tipus | Restricció |
| --- | --- | --- |
| `file` | fitxer | En mode mock, una imatge o vídeo. Amb Gemini activat, un vídeo admès de 250 MB com a màxim. |

Exemple:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze/damages \
  -F "file=@walkaround.mp4"
```

Resposta per defecte (`DAMAGE_GEMINI_ENABLED` absent o diferent d'`1`):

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
      "evidence_available": false,
      "evidence": null,
      "confidence": 0.87
    }
  ],
  "report": {
    "overall_status": "attention",
    "summary": "Els pneumàtics posteriors necessiten substitució i s'han detectat dos danys visibles.",
    "recommendations": [
      "Substituir els dos pneumàtics de l'eix posterior.",
      "Documentar els danys abans d'iniciar els treballs del taller."
    ]
  }
}
```

Amb `DAMAGE_GEMINI_ENABLED=1`, `GEMINI_API_KEY` i `GEMINI_VIDEO_MODEL` configurats, una anàlisi completada retorna `mock: false`. Cada dany inclou `evidence` amb `timestamp_seconds`, `mime_type: "image/jpeg"` i `image_base64`; el fotograma es deriva localment del vídeo al timestamp proposat per Gemini. El frontend el mostra des de la resposta en memòria i l'exclou de `sessionStorage`. `confidence` és `0.0` fins que l'equip calibra el detector amb vídeos anotats. Camps opcionals afegits per a la fitxa d'entrada, que poden faltar o valer `null` (dades sintètiques o respostes antigues):

- `certainty`: `"confirmed"` si el dany es veu clarament o `"possible"` si és dubtós. Els dubtosos no s'ometen: el frontend els mostra com a «Pendent de verificar» amb el client.
- `evidence.region`: `{ "x", "y", "width", "height" }`, en fraccions de 0 a 1 de l'amplada i l'alçada del fotograma, amb el requadre aproximat del dany. Es calcula a partir del `box_2d` de Gemini (`[ymin, xmin, ymax, xmax]` de 0 a 1000); un requadre invàlid es descarta sense descartar el dany. El frontend hi dibuixa el cercle i en fa la vista ampliada.

La zona (`location`) es demana en català, amb la peça, l'eix, el costat si n'hi ha i, si es veu, la posició dins la peça (p. ex. «para-xocs posterior, cantonada dreta»). El resum utilitza llenguatge de possibilitat i exigeix revisió humana; no afirma avaries mecàniques, causes, reparacions ni costos.

`filename` té tipus `string | null`. El valor de l'exemple representa una pujada amb nom de fitxer. L'anàlisi real admet `video/mp4`, `video/mpeg`, `video/mpg`, `video/quicktime`, `video/mov`, `video/webm`, `video/3gpp`, `video/avi`, `video/x-msvideo`, `video/wmv`, `video/x-ms-wmv` i `video/x-flv`. Els àlies habituals de navegador per a MOV, AVI i WMV es normalitzen al MIME admès per Gemini abans de la pujada.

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

Moneda o superfície del dibuix no detectada (`422`):

```json
{
  "detail": {
    "code": "TREAD_ANALYSIS_FAILED",
    "message": "center: No one-euro coin circle detected; crop closer and avoid glare.",
    "zones": {
      "center": "No one-euro coin circle detected; crop closer and avoid glare."
    }
  }
}
```

Aquest error només es retorna quan no es pot llegir cap zona: `detail.zones` conté el motiu de cadascuna i `detail.message` les uneix amb `; `. El frontend en mostra una indicació per zona perquè només calgui repetir aquelles fotos.

Fitxer declarat com a imatge però no descodificable (`422`):

```json
{
  "detail": {
    "code": "INVALID_TREAD_IMAGE",
    "message": "center: image_bytes are not a supported image"
  }
}
```

Nombre incorrecte de fotografies del dibuix (`422`):

```json
{
  "detail": {
    "code": "INVALID_IMAGE_COUNT",
    "message": "Upload exactly three tread images in inner, center, outer order."
  }
}
```

Fotografia del dibuix de més de 15 MB (`413`):

```json
{
  "detail": {
    "code": "TREAD_IMAGE_TOO_LARGE",
    "message": "inner: Upload a tread photo no larger than 15 MB."
  }
}
```

Vídeo no admès amb Gemini activat (`415`):

```json
{
  "detail": {
    "code": "UNSUPPORTED_DAMAGE_VIDEO_TYPE",
    "message": "Upload a supported 360-degree vehicle video."
  }
}
```

Vídeo de més de 250 MB (`413`): `DAMAGE_VIDEO_TOO_LARGE`.

Configuració absent, error de pujada/processament, resposta invàlida, timestamp invàlid o eliminació remota fallida (`503`): `DAMAGE_ANALYSIS_UNAVAILABLE`. El client ha de permetre reintentar o documentar els danys manualment.

## Integració dels algoritmes

Els responsables dels algoritmes han de conservar les respostes documentades i substituir només la font del resultat:

```python
analyze_sidewall(image) -> SidewallResult
measure_tread(images_by_zone) -> TreadResult
analyze_damage_video(video_path, mime_type) -> DamageAnalysis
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
