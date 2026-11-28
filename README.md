# Rodi Vision

> Un taller que hi veu: pneumàtics i carrosseria analitzats amb la càmera del mòbil.

Projecte de l'equip per al repte de **Rodi Motor Services** a la **HackEPS 2026**. Disposem de 24 hores i som quatre desenvolupadors treballant amb agents d'IA en paral·lel.

## Estat actual

El repositori és en fase d'**implementació de l'MVP**. L'arquitectura mínima aprovada és un frontend React + TypeScript i un backend Python amb FastAPI. Els endpoints simulats permeten construir el flux visual; l'anàlisi de profunditat ja utilitza una baseline experimental amb sonda de colors.

L'entorn de treball compartit és **Windows 11 amb WSL i Git**.

## Objectiu del repte

En menys de tres minuts de temps actiu, un recepcionista sense formació prèvia ha de poder fotografiar els quatre pneumàtics i fer una volta de 360° al vehicle. El sistema ha d'interpretar els pneumàtics, estimar-ne la profunditat del dibuix, documentar els danys visibles i generar resultats útils per al client i el taller.

| Nivell | Resultat esperat | Punts |
| --- | --- | ---: |
| 1. Desxifra el codi | Interpretar text transcrit del flanc | 100 |
| 2. Llegeix el flanc | Extreure i interpretar dades des d'una fotografia | 200 |
| 3. Quant dibuix queda? | Mesurar interior, centre i exterior | 300 |
| 4. Informe per al client | Explicar l'estat i les recomanacions | 200 |
| 5. La volta de 360° | Detectar, localitzar i documentar danys | 400 |

La taula anterior és un resum no normatiu. La puntuació completa, els pesos d'avaluació i el desempat del nivell 3 es defineixen a [docs/challenge.md](docs/challenge.md#sistema-davaluació).

## Documentació

Cada tipus d'informació té un únic propietari:

- [AGENTS.md](AGENTS.md): instruccions operatives canòniques per a tots els agents.
- [CLAUDE.md](CLAUDE.md): adaptador mínim de Claude Code que importa `AGENTS.md`.
- [docs/challenge.md](docs/challenge.md): briefing, puntuació, recursos, restriccions i lliurables.
- [docs/requirements.md](docs/requirements.md): requisits traçables, criteris de verificació, inferències i preguntes pendents.
- [docs/api.md](docs/api.md): contracte estable entre el frontend, FastAPI i els algoritmes.
- [docs/sidewall-design.md](docs/sidewall-design.md): disseny, configuració i límits de l'anàlisi del flanc amb Gemini.
- [docs/tread-depth-experiment.md](docs/tread-depth-experiment.md): baseline experimental, protocol físic i avaluació de profunditat.
- [docs/collaboration.md](docs/collaboration.md): metodologia lleugera per a les quatre persones i els seus agents.
- [docs/ecc-onboarding.md](docs/ecc-onboarding.md): procediment perquè Codex o Claude instal·lin i verifiquin ECC a l'entorn d'un membre de l'equip.

El README és la porta d'entrada i ofereix només un resum no normatiu. Si divergeix d'un document canònic, preval el document canònic corresponent.

## Execució i serveis

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
uvicorn app.main:app --reload --env-file .env
```

L'API queda disponible a `http://127.0.0.1:8000` i la documentació interactiva a `http://127.0.0.1:8000/docs`.

El fitxer local `backend/.env` és opcional i està ignorat per Git. Per activar l'anàlisi experimental de fotografies del flanc amb Gemini, cal completar-lo sense cometre la clau:

```dotenv
SIDEWALL_GEMINI_ENABLED=1
GEMINI_API_KEY=la_clau_local
GEMINI_MODEL=gemini-3.8-flash
```

L'opció `--env-file .env` és la que carrega aquestes variables; el backend no llegeix el fitxer automàticament si s'omet aquesta opció. Sense `SIDEWALL_GEMINI_ENABLED=1`, la ruta de fotografia del flanc continua retornant el mock.

Executar les proves:

```bash
cd backend
source .venv/bin/activate
python -m pytest
```

Endpoints disponibles:

- `GET /api/health`
- `GET /api/mock/inspection`
- `POST /api/analyze/sidewall`
- `POST /api/analyze/sidewall/manual`
- `POST /api/analyze/tread`
- `POST /api/analyze/damages`

El contracte complet és a [docs/api.md](docs/api.md). La lectura manual del flanc valida dades localment; la ruta de fotografia retorna `mock: true` per defecte i `mock: false` quan Gemini està activat i completa la lectura. La profunditat retorna `mock: false` quan pot llegir les tres captures de la sonda. Els danys, inclosos els vídeos de la volta de 360°, encara retornen `mock: true`: el projecte no envia vídeos a Gemini actualment.

### Servei extern: Gemini Developer API

Gemini s'utilitza exclusivament per extreure els camps visibles d'una fotografia del flanc. Quan està activat, el backend envia a Google els píxels de la imatge preprocessada i el prompt d'extracció; no hi ha persistència local de la fotografia. El model configurat per al desenvolupament és `gemini-3.8-flash`. Aquesta integració no cobreix l'anàlisi de vídeos de danys: implementar-la requeriria una integració separada amb la Files API i una revisió de privacitat.

No s'ha d'activar amb fotografies o vídeos privats de RODI fins que RODI o els organitzadors n'autoritzin explícitament l'enviament i l'equip confirmi les condicions d'ús i retenció del proveïdor. Vegeu [docs/sidewall-design.md](docs/sidewall-design.md#gemini-configuration-and-data-exposure) per als límits tècnics i de dades.

## Restriccions importants

- No s'ha de publicar ni reutilitzar fora de la HackEPS el material privat proporcionat per RODI.
- No s'han de versionar fotografies, vídeos, credencials ni conjunts de dades privats.
- Abans d'enviar material de RODI a un servei extern cal confirmar-ne l'autorització.
- No hi ha un esquema JSON obligatori dels organitzadors; l'equip defineix i documenta el seu propi contracte.
- Els valors de frontera del semàfor de profunditat, especialment `4,0 mm`, requereixen confirmació.

## Prioritat actual

Completar un flux visual amb dades simulades i substituir progressivament cada resposta per resultats reals, amb prioritat experimental per a la profunditat del dibuix.
