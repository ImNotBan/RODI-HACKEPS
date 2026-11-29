# Rodi Vision

> Un taller que hi veu: pneumàtics i carrosseria analitzats amb la càmera del mòbil.

Projecte de l'equip per al repte de **Rodi Motor Services** a la **HackEPS 2026**. Disposem de 24 hores i som quatre desenvolupadors treballant amb agents d'IA en paral·lel.

## Estat actual

El repositori és en fase d'**implementació de l'MVP**. L'arquitectura mínima aprovada és un frontend React + TypeScript i un backend Python amb FastAPI. Els endpoints simulats permeten construir el flux visual; l'anàlisi de profunditat ja utilitza una baseline experimental amb una moneda d'1 € inserida al solc.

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

El fitxer local `backend/.env` és opcional i està ignorat per Git. Per activar les anàlisis experimentals amb Gemini, cal completar-lo sense cometre la clau:

```dotenv
SIDEWALL_GEMINI_ENABLED=1
GEMINI_API_KEY=la_clau_local
GEMINI_MODEL=gemini-3.8-flash
DAMAGE_GEMINI_ENABLED=1
GEMINI_VIDEO_MODEL=gemini-3.8-flash
```

L'opció `--env-file .env` és la que carrega aquestes variables; el backend no llegeix el fitxer automàticament si s'omet aquesta opció. Cada flag activa una integració independent. Sense `SIDEWALL_GEMINI_ENABLED=1`, la ruta de fotografia del flanc retorna el mock; sense `DAMAGE_GEMINI_ENABLED=1`, la ruta de danys també retorna el mock. Activeu el flag de danys només en un desplegament on tots els vídeos rebuts estiguin autoritzats per a Gemini.

Executar les proves:

```bash
cd backend
source .venv/bin/activate
python -m pytest
```

### Scripts de correcció

S'executen des de `backend/`, amb l'entorn virtual actiu, i escriuen el resultat en JSON per la sortida estàndard.

```bash
# Nivell 1 · text transcrit del flanc: fitxers .txt (un pneumàtic per fitxer) o --text en línia
python -m scripts.read_sidewall --text "205/55 R16 91V DOT 4B2X 3423"
python -m scripts.read_sidewall transcripcions/ --out-dir resultats/

# Nivell 2 · fotografia del flanc (envia la imatge a Gemini: només amb dades autoritzades)
python -m scripts.read_sidewall fotos/ --allow-gemini --env-file .env --out-dir resultats/

# Nivell 3 · profunditat del dibuix: tres fotos amb la moneda d'1 €
python -m scripts.measure_tread --inner interior.jpg --center centre.jpg --outer exterior.jpg

# Nivell 5 · comparar els danys detectats amb una anotació de referència
python -m scripts.evaluate_damages --reference ../data/private/referencia.json --predicted ../data/private/resposta.json
```

`evaluate_damages` compara la resposta de `POST /api/analyze/damages` amb una anotació feta per una persona (format a `backend/eval/damage_reference.example.json`) i diu quants danys s'han trobat, quants confirmats, si el costat és correcte i quines deteccions no hi són. Les anotacions i les respostes de vídeos de RODI són privades: van a `data/private/`, que Git ignora.

`read_sidewall` accepta fitxers i carpetes, i barreja `.txt` i fotos JPEG/PNG/WebP. Retorna un array amb un element per entrada, i amb `--out-dir` escriu també un `<nom>.json` per element. Cada element té `element`, `level` i `status`: `ok` amb `result` segons `SidewallResult` de [docs/api.md](docs/api.md), `correction_required` amb `readable_values` i `fields_to_correct`, o `error` amb `error.code`. El nivell 1 no surt de la màquina. Sense `--allow-gemini`, les fotos no s'envien i retornen `SIDEWALL_ANALYSIS_UNAVAILABLE`; mai es retornen dades simulades. El format JSON de l'avaluador encara no s'ha proporcionat: el d'aquí és el contracte de l'equip i caldrà adaptar-lo quan es conegui.

Endpoints disponibles:

- `GET /api/health`
- `GET /api/mock/inspection`
- `POST /api/analyze/sidewall`
- `POST /api/analyze/sidewall/manual`
- `POST /api/analyze/tread`
- `POST /api/analyze/damages`

El contracte complet és a [docs/api.md](docs/api.md). La lectura manual del flanc valida dades localment; la ruta de fotografia retorna `mock: true` per defecte i `mock: false` quan Gemini està activat i completa la lectura. La profunditat rep exactament tres fotografies amb una moneda d'1 €, en ordre interior, centre i exterior; retorna les tres mesures, el mínim i el semàfor amb `mock: false`. La ruta de danys accepta el vídeo de la volta de 360°: retorna dades sintètiques per defecte i, quan la integració està activada, danys visibles, timestamps, fotogrames JPEG d'evidència i un informe prudent amb `mock: false`.

### Servei extern: Gemini Developer API

Gemini s'utilitza per extreure els camps visibles d'una fotografia del flanc i, en una integració separada, per detectar danys exteriors visibles en un vídeo de 360°. En el primer cas, el backend envia a Google els píxels preprocessats i el prompt d'extracció. En el segon, el paquet `google-genai` puja temporalment el vídeo mitjançant la Files API, espera que sigui processable i demana una resposta JSON estructurada. El backend intenta eliminar el fitxer remot en tots els resultats, elimina sempre la còpia temporal local i extreu localment els fotogrames JPEG indicats. No hi ha persistència pròpia, però el vídeo sí que queda exposat al proveïdor durant el processament; cal confirmar per separat les condicions de retenció de Google. Els models de foto i vídeo es configuren amb `GEMINI_MODEL` i `GEMINI_VIDEO_MODEL`. Referències oficials: [comprensió de vídeo](https://ai.google.dev/gemini-api/docs/video-understanding), [Files API](https://ai.google.dev/api/files) i [sortides estructurades](https://ai.google.dev/gemini-api/docs/structured-output).

No s'ha d'activar amb fotografies o vídeos privats de RODI fins que RODI o els organitzadors n'autoritzin explícitament l'enviament i l'equip confirmi les condicions d'ús i retenció del proveïdor. El flag del servidor és una barrera operativa, no una prova de consentiment de cada fitxer. Vegeu [docs/sidewall-design.md](docs/sidewall-design.md#gemini-configuration-and-data-exposure) per als límits específics del flanc.

### Frontend i backend junts a Windows (PowerShell)

Calen Python 3.12 i Node.js 22.22 o posterior. Obre dues finestres de PowerShell a l'arrel del repositori.

Finestra 1 · backend (port `8000`):

```powershell
cd backend
py -3.12 -m venv .venv                          # només la primera vegada
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -m pytest              # opcional: proves
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Finestra 2 · frontend (port `5173`):

```powershell
cd frontend
npm install                                     # només la primera vegada o si canvia package-lock.json
npm run dev
```

Obre `http://localhost:5173`. El frontend crida rutes relatives `/api/...` i Vite les reenvia (proxy) a `http://127.0.0.1:8000`, de manera que no cal configurar CORS ni la IP del backend. Comprovació ràpida: `http://localhost:5173/api/health` ha de respondre `{"status":"ok", ...}`.

Proves del frontend: `npm test` (Vitest) i, amb el backend en marxa, `npm run test:e2e` (Playwright, flux de demo a 390×844; la primera vegada cal `npx playwright install chromium`).

Des del mòbil (mateixa xarxa Wi-Fi que el portàtil):

```powershell
cd frontend
npm run dev:mobile
```

Obre al mòbil l'adreça `https://<IP-del-portàtil>:5173` que mostra Vite a la línia `Network`. Cal HTTPS perquè el navegador permeti la càmera. En un iPhone no n'hi ha prou amb acceptar l'avís d'un certificat autosignat: el certificat ha d'incloure la IP emprada i la seva CA local s'ha d'instal·lar i marcar com a fiable a iOS. Els fitxers locals es guarden a `frontend/.cert/`, queden ignorats per Git i no s'han de compartir ni versionar. El backend continua a `127.0.0.1:8000`, perquè el mòbil només parla amb Vite i Vite li passa les crides `/api`. Si el mòbil no hi arriba, permet Node.js al Tallafoc del Windows per a xarxes privades.

**Demo sense captures:** a l'inici, «Veure una demo» carrega `GET /api/mock/inspection` (dades simulades, marcades com a tals) i permet recórrer totes les pantalles sense fotos ni formularis.

**Demo guiada amb una roda:** en una inspecció nova, completeu la primera roda amb el flux normal de captura o correcció manual. A partir de la roda següent apareix «Saltar anàlisi (demo)», que carrega només aquella roda des de `GET /api/mock/inspection`, la manté marcada com a simulada i avança sense perdre el primer resultat.

**Cotxe 3D:** model «Car Concept» de Khronos (CC-BY 4.0) optimitzat a `frontend/public/models/car.glb`, amb l'entorn d'il·luminació local de Poly Haven (CC0). Atribucions a [Recursos de tercers](#recursos-de-tercers). Si el 3D falla o va lent, el visor passa a la vista 2D.

### PWA i desplegament de la demo en una sola URL

El build de producció és una PWA instal·lable. El manifest, les icones i el service worker viuen al frontend; durant la primera visita el service worker desa només la interfície i els recursos estàtics generats per Vite. Les rutes `/api`, les respostes d'anàlisi, les fotografies i els vídeos sempre passen per xarxa i no entren a la memòria cau ni a una cua offline. Per tant, la PWA pot obrir la interfície sense connexió després d'una primera visita completada, però l'anàlisi continua necessitant el backend (`Q-13`). Les actualitzacions no forcen una recàrrega d'una inspecció en curs.

El `Dockerfile` de l'arrel construeix Vite i serveix la PWA i FastAPI des d'un sol procés i origen. Això conserva les crides relatives `/api`, evita configurar CORS i dona a la càmera el context HTTPS que necessita el mòbil. Prova local reproduïble:

```bash
docker build -t rodi-vision-demo .
docker run --rm -p 8000:8000 --name rodi-vision-demo rodi-vision-demo
```

Obre `http://localhost:8000` i comprova `http://localhost:8000/api/health`. `localhost` és un context segur al mateix ordinador; per a la càmera d'un mòbil cal la URL HTTPS del desplegament o el procediment local certificat de l'apartat anterior. El contenidor usa un sol worker per limitar la memòria durant OpenCV i els uploads.

Per a la demo, l'opció més simple és crear un **Render Web Service** des d'un commit revisat del repositori, seleccionar el runtime Docker, indicar `/api/health` com a health check i deixar que Render assigni `PORT` i la URL HTTPS. El pla gratuït dorm després de 15 minuts i pot trigar aproximadament un minut a despertar; per al jurat, convé un pla sense suspensió o, com a mínim, obrir la URL uns minuts abans i no deixar-la inactiva. La configuració actual de Render i les limitacions del pla gratuït són a la [documentació de serveis web](https://render.com/docs/web-services), [Docker](https://render.com/docs/docker) i [pla gratuït](https://render.com/docs/free).

Abans de la demo allotjada:

1. Deixar absents `SIDEWALL_GEMINI_ENABLED`, `DAMAGE_GEMINI_ENABLED` i `TREAD_DEBUG_DIR`; així el flanc i els danys usen els mocks marcats i no s'envien a Google ni es desen captures de debug.
2. Provar al mateix pla una fotografia del dibuix i un vídeo representatiu creat per l'equip; el contracte admet fins a 250 MB, però el límit real del proveïdor i els còdecs H.264/HEVC s'han de validar.
3. Verificar `/`, una ruta profunda com `/informe`, `/api/health` i el flux «Veure una demo». Preparar també el vídeo o les captures de reserva recomanats pel repte.
4. Instal·lar-la des de Chrome amb «Instal·la l'aplicació» o, a iOS, amb «Compartir → Afegir a la pantalla d'inici», i comprovar càmera i mode standalone abans de l'assaig.

Render és un servei extern opcional: si es desplega, rep totes les peticions i uploads abans que FastAPI els processi, i el seu sistema de fitxers és efímer. Això no demostra esborrat immediat ni autoritza material privat. La URL tampoc no té autenticació. Per `SEC-01`–`SEC-03`, la demo pública ha d'usar només dades sintètiques o creades i autoritzades per l'equip, i el servei s'ha d'apagar després de l'ús. Activar Gemini afegeix una segona exposició a Google i continua bloquejat per `Q-11` fins que hi hagi autorització explícita.

### Branca `stable`

`stable` és l'última versió verificada de `main`: build del frontend, `pytest` del backend i una inspecció sencera a través del proxy, sense errors. Només s'actualitza des de `main` (`git merge --ff-only main`) quan tot això passa. Per integrar algoritmes reals, crea la branca a partir de `stable` i mantén el contracte de [docs/api.md](docs/api.md).

## Recursos de tercers

- Model 3D del visor (`frontend/public/models/car.glb`): «Car Concept» de Khronos Group
  (glTF-Sample-Assets), llicència CC-BY 4.0. Atribució i canvis a
  `frontend/public/models/car.LICENSE.txt`. Es serveix des de l'app, sense cap servei extern.
- Entorn d'il·luminació del visor (`frontend/public/models/env/studio_small_09_1k.hdr`): «Studio Small 09»
  de Poly Haven (https://polyhaven.com/a/studio_small_09), llicència CC0. Es serveix en local.

## Restriccions importants

- No s'ha de publicar ni reutilitzar fora de la HackEPS el material privat proporcionat per RODI.
- No s'han de versionar fotografies, vídeos, credencials ni conjunts de dades privats.
- Abans d'enviar material de RODI a un servei extern cal confirmar-ne l'autorització.
- No hi ha un esquema JSON obligatori dels organitzadors; l'equip defineix i documenta el seu propi contracte.
- Els valors de frontera del semàfor de profunditat, especialment `4,0 mm`, requereixen confirmació.

## Prioritat actual

Completar un flux visual amb dades simulades i substituir progressivament cada resposta per resultats reals, amb prioritat experimental per a la profunditat del dibuix.
