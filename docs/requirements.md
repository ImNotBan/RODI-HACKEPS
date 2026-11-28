# Requisits i criteris de verificació

Aquest document converteix el briefing de [challenge.md](challenge.md) en elements traçables. Manté separats els requisits explícits, les inferències de treball i les preguntes pendents.

## Convencions

- **Explícit:** afirmat al briefing facilitat per l'equip.
- **Inferència:** interpretació útil però no confirmada; no és vinculant.
- **Pendent:** necessita una resposta de RODI, dels organitzadors o de l'equip.
- **Contracte intern MVP:** decisió executable de l'equip; no confirma què exigirà l'avaluació.
- **Evidència:** observació o artefacte que permetrà verificar el requisit; no implica que ja existeixi.

## Requisits funcionals explícits

| ID | Requisit | Evidència prevista |
| --- | --- | --- |
| `FR-01` | Interpretar el text transcrit del flanc d'un pneumàtic. | Casos amb entrada i sortida esperada. |
| `FR-02` | Extreure d'una fotografia real del flanc la mateixa informació interpretada al nivell 1. | Conjunt de fotografies representatives amb dades de referència. |
| `FR-03` | Mesurar en mil·límetres la profunditat del dibuix a les zones interior, centre i exterior. | Comparació amb profundímetre físic i mètrica oficial. |
| `FR-04` | Acceptar un protocol de captura definit per l'equip amb entre una i tres fotografies de la banda de rodament. | Protocol reproduïble i prova cronometrada. |
| `FR-05` | Classificar la profunditat amb el semàfor del repte. | Proves de frontera; `4,0 mm` queda bloquejat fins a confirmació. |
| `FR-06` | Generar un informe clar, útil i honest a partir dels resultats de la inspecció dels pneumàtics. | Revisió de claredat, coherència de mesures i recomanacions. |
| `FR-07` | Analitzar una inspecció de 360° i detectar danys visibles. | Casos anotats per RODI i revisió del jurat. |
| `FR-08` | Localitzar cada dany detectat i documentar-lo amb fotografies en una fitxa d'entrada. | Dany amb categoria, zona i evidència visual; format final pendent. |
| `FR-09` | Permetre introducció manual de dades per continuar quan un nivell automàtic no funcioni. | Flux complet amb un nivell substituït manualment. |

### Camps explícits del nivell 1

L'exemple exigeix interpretar, com a mínim, els conceptes següents quan siguin presents:

- amplada en mil·límetres;
- perfil com a relació d'alçada del flanc;
- tipus de construcció;
- diàmetre de llanta en polzades;
- índex de càrrega i la seva equivalència;
- índex de velocitat i la seva equivalència;
- codi DOT de setmana i any;
- antiguitat del pneumàtic.

Quins camps són obligatoris en tots els casos i quines variants s'avaluaran és una qüestió pendent.

### Contracte intern provisional del flanc

Mentre `Q-07` continuï pendent, el model executable `SidewallResult` exigeix aquests camps a totes les respostes de l'API:

- `width_mm`, `aspect_ratio`, `construction` i `rim_inches`;
- `load_index` i `load_kg`;
- `speed_index` i `speed_kmh`;
- `dot_week` i `dot_year`;
- `confidence`.

Aquesta obligatorietat és una decisió interna de l'MVP, no un requisit confirmat pels organitzadors. `confidence` és metadada de l'algoritme, no informació llegida del flanc. L'antiguitat no té ara un camp propi al contracte i s'ha de derivar de `dot_week` i `dot_year`; afegir-la com a camp requeriria un canvi coordinat del contracte.

## Requisits d'experiència i qualitat explícits

| ID | Requisit | Evidència prevista |
| --- | --- | --- |
| `UX-01` | Un recepcionista sense formació prèvia ha de completar la captura en menys de tres minuts de temps actiu. | Prova cronometrada amb temps actiu separat del processament. |
| `UX-02` | L'informe ha de facilitar la comprensió de l'estat i les recomanacions. | Prova amb usuaris o rúbrica de revisió del jurat. |
| `NFR-01` | El nivell 2 ha de ser robust davant captures normals de taller i fotografies de baixa qualitat. | Conjunt de casos amb condicions degradades representatives. |
| `NFR-02` | El codi ha de ser clar i la solució tècnicament robusta. | Revisió de codi i evidència de proves; criteri exacte del jurat pendent. |
| `NFR-03` | La profunditat ha d'assolir error mitjà `≤ 0,5 mm` per a puntuació completa o fins a `1 mm` per a puntuació parcial. | Càlcul amb la definició oficial de l'error, encara pendent. |
| `NFR-04` | La demo ha de durar entre 5 i 10 minuts i anar seguida de 3 minuts de preguntes. | Assaig cronometrat i guió final. |

## Privacitat i restriccions explícites

| ID | Requisit | Evidència prevista |
| --- | --- | --- |
| `SEC-01` | No publicar ni reutilitzar fora de la HackEPS les dades proporcionades per RODI. | Revisió del repositori i dels lliurables. |
| `SEC-02` | Protegir dades privades, fotografies, vídeos i credencials. | Cap secret o material privat versionat; controls acordats. |
| `SEC-03` | Confirmar l'autorització abans d'enviar dades privades a serveis externs. | Autorització registrada abans de cada integració afectada. |
| `CON-01` | Documentar al README totes les API i serveis utilitzats. | Inventari complet abans del lliurament. |
| `CON-02` | Definir i documentar un contracte JSON propi, ja que no hi ha cap esquema obligatori dels organitzadors. | Frontend, backend i script comparteixen el mateix contracte versionat. |

## Lliurables explícits

| ID | Lliurable | Criteri mínim conegut |
| --- | --- | --- |
| `DEL-01` | Repositori amb codi font. | Accessible per al lliurament. |
| `DEL-02` | README. | Instruccions d'execució i serveis utilitzats. |
| `DEL-03` | Script de correcció. | Rep imatges i retorna un JSON per element segons el contracte definit per l'equip. |
| `DEL-04` | Aplicació mòbil o web mòbil realment funcional. | Flux demostrable; no cal que sigui nativa. |
| `DEL-05` | Demo en directe. | Durada de 5 a 10 minuts. |
| `DEL-06` | Torn de preguntes. | Tres minuts. |

També es recomana, però no consta com a obligatori, un vídeo o captures de reserva.

## Criteris d'avaluació i traçabilitat

| Àrea | Requisits principals | Avaluació coneguda |
| --- | --- | --- |
| Nivell 1, 100 punts | `FR-01` | Script automàtic. |
| Nivell 2, 200 punts | `FR-02`, `NFR-01` | Script automàtic. |
| Nivell 3, 300 punts | `FR-03`–`FR-05`, `NFR-03` | Script automàtic; error de mesura; desempat. |
| Nivell 4, 200 punts | `FR-06`, `UX-02` | Valoració del jurat. |
| Nivell 5, 400 punts | `FR-07`, `FR-08` | Valoració del jurat. |
| Utilitat i rapidesa, 20% | `UX-01`, `UX-02`, `FR-09` | Ús real, rapidesa i claredat. |
| Qualitat tècnica, 10% | `NFR-01`, `NFR-02`, `SEC-01`–`SEC-03` | Robustesa i codi clar. |
| Presentació, 10% | `NFR-04`, `DEL-05`, `DEL-06` | Demo i respostes. |

Els nivells i la demo formen el 60% restant de la nota final. La normalització exacta dels 1.200 punts dins d'aquest 60% no s'ha especificat.

## Casos de frontera que cal preservar

Quan la classificació estigui confirmada, cal provar almenys:

- `1,59 mm` i `1,60 mm`;
- `2,99 mm` i `3,00 mm`;
- `3,99 mm` i `4,00 mm`.

No s'ha d'assignar una expectativa definitiva a `4,00 mm` fins que RODI resolgui la contradicció.

Per mantenir executable l'MVP mentre `Q-06` continua oberta, el contracte intern classifica `4,00 mm` com a `ok`, seguint el semàfor visual facilitat a l'equip. Aquesta decisió interna no converteix la frontera en un requisit oficial confirmat.

## Inferències de treball, no confirmades

| ID | Inferència | Motiu | Com es confirmarà |
| --- | --- | --- | --- |
| `INF-01` | La captura dels quatre pneumàtics forma part del límit de tres minuts. | És part del flux del recepcionista. | Preguntar als organitzadors i cronometrar el protocol. |
| `INF-02` | Cada dany del nivell 5 necessitarà com a mínim categoria, zona del vehicle i referència visual. | És la interpretació mínima de «localitzat i documentat». | Confirmar taxonomia i format de sortida. |
| `INF-03` | El joc privat hauria de reproduir el protocol de captura acceptat. | Altrament no es podria avaluar una referència física definida per l'equip. | Confirmar com es generaran les entrades del corrector. |
| `INF-04` | El temps automàtic es mesurarà separat del temps actiu, però continuarà afectant la demo i la utilitat percebuda. | El briefing només l'exclou del límit de tres minuts. | Confirmar si hi ha timeout o límit de latència total. |
| `INF-05` | La comparació entrada/sortida del nivell 5 és opcional i no s'ha d'incloure en l'abast base. | Es presenta com a funcionalitat extra. | Confirmar si aporta punts addicionals. |

## Preguntes pendents prioritzades

### Mesura de profunditat

- `Q-04`: Com es defineix i agrega l'error del nivell 3: per zona, pneumàtic, imatge, vehicle o conjunt?
- `Q-05`: El joc privat seguirà el protocol de captura de l'equip i admetrà moneda, regla o plantilla?

### Bloquegen comportament funcional

- `Q-06`: A `4,0 mm` la classificació és «planificar» o «correcte»?
- `Q-07`: Quins camps del flanc són obligatoris i quines variants, absències i soroll s'esperen?
- `Q-08`: Quin format, idioma i contingut mínim necessita l'informe del nivell 4?
- `Q-09`: Quina taxonomia, granularitat de localització i format de sortida necessita el nivell 5?
- `Q-10`: La comparació entrada/sortida aporta punts? Com s'avalua?

### Bloquegen serveis i dades

- `Q-11`: Es poden enviar fotografies o vídeos de RODI a serveis externs? Quins serveis o condicions estan autoritzats?
- `Q-12`: Es pot incloure material de RODI al repositori privat, al vídeo de reserva o a la presentació?
- `Q-13`: Hi haurà connexió a Internet fiable durant la demo i el corrector tindrà accés a xarxa?

### Aclariments d'avaluació

- `Q-14`: Com es normalitzen els 1.200 punts dels nivells dins del 60% de la nota final?
- `Q-15`: Com s'atorga la puntuació parcial fora dels llindars publicats del nivell 3?
- `Q-16`: Quin és el límit, si n'hi ha, per al temps total de processament?

### Decisions internes pendents del contracte

- `Q-17`: Per a l'MVP, les correccions manuals de `FR-09` només viuran a l'estat del frontend o s'han de desar al backend?
- `Q-18`: El flux de l'MVP necessita endpoints per crear inspeccions i generar informes, o el frontend compondrà el flux i l'informe amb els resultats d'anàlisi existents?

## Regla d'actualització

Quan arribi una resposta oficial:

1. actualitzar el requisit afectat i la seva evidència;
2. retirar o resoldre la pregunta corresponent;
3. indicar la font i la data de confirmació;
4. no copiar la mateixa resposta a altres documents: enllaçar aquest document o [challenge.md](challenge.md), segons qui sigui el propietari del fet.
