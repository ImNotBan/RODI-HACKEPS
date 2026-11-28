# Contracte de l'API

Aquest document és la font canònica del contracte HTTP entre el frontend React, el backend FastAPI i els algoritmes de visió. L'API ofereix dades sintètiques per defecte i permet activar l'anàlisi de fotos del flanc amb Gemini.

## Estat del contracte

- **Estable per a l'MVP:** rutes, noms dels camps i tipus principals.
- **Simulat per defecte:** anàlisi de fotos del flanc, profunditat, danys i informe. L'entrada manual del flanc valida les dades introduïdes.
- **Desenvolupament:** `GET /api/mock/inspection` continuarà disponible per construir i provar el frontend.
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

## Resum d'endpoints

| Mètode | Ruta | Ús |
| --- | --- | --- |
| `GET` | `/api/health` | Comprovar que el backend està disponible. |
| `GET` | `/api/mock/inspection` | Obtenir una inspecció sintètica completa per al frontend. |
| `POST` | `/api/analyze/sidewall` | Analitzar una fotografia del flanc. |
| `POST` | `/api/analyze/sidewall/manual` | Validar una transcripció o una correcció del flanc. |
| `POST` | `/api/analyze/tread` | Analitzar entre una i tres fotografies del dibuix. |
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
| `files` | llista de fitxers | Entre una i tres imatges. Repetir el camp per cada imatge. |

Exemple:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze/tread \
  -F "files=@inner.jpg" \
  -F "files=@center.jpg" \
  -F "files=@outer.jpg"
```

Resposta:

```json
{
  "mock": true,
  "filenames": ["inner.jpg", "center.jpg", "outer.jpg"],
  "result": {
    "inner_mm": 4.7,
    "center_mm": 4.8,
    "outer_mm": 4.6,
    "minimum_mm": 4.6,
    "status": "ok",
    "confidence": 0.91
  }
}
```

Valors possibles de `status`:

```text
illegal | replace | plan | ok
```

El comportament exacte a `4,0 mm` continua pendent de confirmació. Els mocks eviten aquest valor de frontera.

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
    "message": "Upload between one and three tread images."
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

## Fora de l'abast actual

- Persistència en SQLite o PostgreSQL: encara no implementada.
- Autenticació i usuaris.
- Emmagatzematge permanent d'imatges o vídeos.
- Generació de PDF.
- Comparació d'entrada i sortida del vehicle.

Aquestes funcionalitats no poden alterar el contracte dels endpoints d'anàlisi sense una necessitat demostrada.
