# Rodi Vision

> Un taller que hi veu: pneumàtics i carrosseria analitzats amb la càmera del mòbil.

Projecte de l'equip per al repte de **Rodi Motor Services** a la **HackEPS 2026**. Disposem de 24 hores i som quatre desenvolupadors treballant amb agents d'IA en paral·lel.

## Estat actual

El repositori és en fase d'**implementació de l'MVP**. L'arquitectura mínima aprovada és un frontend React + TypeScript i un backend Python amb FastAPI. Els endpoints simulats permeten construir el flux visual abans que els algoritmes reals estiguin disponibles.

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
- [docs/collaboration.md](docs/collaboration.md): metodologia lleugera per a les quatre persones i els seus agents.
- [docs/ecc-onboarding.md](docs/ecc-onboarding.md): procediment perquè Codex o Claude instal·lin i verifiquin ECC a l'entorn d'un membre de l'equip.

El README és la porta d'entrada i ofereix només un resum no normatiu. Si divergeix d'un document canònic, preval el document canònic corresponent.

## Execució i serveis

### Backend simulat

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

L'API queda disponible a `http://127.0.0.1:8000` i la documentació interactiva a `http://127.0.0.1:8000/docs`.

Executar les proves:

```bash
cd backend
source .venv/bin/activate
pytest
```

Endpoints disponibles:

- `GET /api/health`
- `GET /api/mock/inspection`
- `POST /api/analyze/sidewall`
- `POST /api/analyze/tread`
- `POST /api/analyze/damages`

El contracte complet és a [docs/api.md](docs/api.md). Les respostes actuals inclouen `mock: true`; quan s'integrin els algoritmes es mantindran els endpoints i els camps documentats, substituint només els valors simulats.

### Frontend i backend junts a Windows (PowerShell)

Calen Python 3.12 i Node.js 22 o posterior. Obre dues finestres de PowerShell a l'arrel del repositori.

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

Des del mòbil (mateixa xarxa Wi-Fi que el portàtil):

```powershell
cd frontend
npm run dev:mobile
```

Obre al mòbil l'adreça `https://<IP-del-portàtil>:5173` que mostra Vite a la línia `Network`. Cal HTTPS perquè el navegador permeti la càmera: el certificat és autosignat i la primera vegada s'ha d'acceptar l'avís. El backend continua a `127.0.0.1:8000`, perquè el mòbil només parla amb Vite i Vite li passa les crides `/api`. Si el mòbil no hi arriba, permet Node.js al Tallafoc del Windows per a xarxes privades.

### Branca `stable`

`stable` és l'última versió verificada de `main`: build del frontend, `pytest` del backend i una inspecció sencera a través del proxy, sense errors. Només s'actualitza des de `main` (`git merge --ff-only main`) quan tot això passa. Per integrar algoritmes reals, crea la branca a partir de `stable` i mantén el contracte de [docs/api.md](docs/api.md).

## Restriccions importants

- No s'ha de publicar ni reutilitzar fora de la HackEPS el material privat proporcionat per RODI.
- No s'han de versionar fotografies, vídeos, credencials ni conjunts de dades privats.
- Abans d'enviar material de RODI a un servei extern cal confirmar-ne l'autorització.
- No hi ha un esquema JSON obligatori dels organitzadors; l'equip defineix i documenta el seu propi contracte.
- Els valors de frontera del semàfor de profunditat, especialment `4,0 mm`, requereixen confirmació.

## Prioritat actual

Completar un flux visual amb dades simulades i substituir progressivament cada resposta per resultats reals, amb prioritat experimental per a la profunditat del dibuix.
