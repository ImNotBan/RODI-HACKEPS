# Repte Rodi Vision

Aquest document és la font canònica dels fets del repte facilitats per l'equip a partir del briefing de RODI. No és una transcripció oficial publicada pels organitzadors; qualsevol contradicció o buit es conserva com a qüestió pendent a [requirements.md](requirements.md).

## Informació general

- **Projecte:** Rodi Vision.
- **Empresa:** Rodi Motor Services.
- **Competició:** HackEPS 2026, 10a edició, Universitat de Lleida.
- **Premi:** 1.000 € per a l'equip guanyador.
- **Equip:** quatre persones.
- **Durada:** 24 hores.
- **Presentadors:** Angel Baró, del Departament de Projectes i IA, i Marc Pàmpols, responsable de Tecnologia de RODI.
- **Proposta:** «Rodi Vision: un taller que hi veu. Pneumàtics i carrosseria analitzats amb la càmera del mòbil.»

## Problema actual

La revisió d'entrada al taller es fa principalment a ull:

- el dibuix dels pneumàtics es revisa visualment;
- la data de fabricació es busca manualment al flanc, pneumàtic a pneumàtic;
- els danys de carrosseria s'anoten en paper, sense fotografies;
- no hi ha una resposta fiable a «aquesta ratllada ja hi era?».

Rodi Vision ha de permetre que:

- la profunditat del dibuix es mesuri amb el mòbil;
- les dades del pneumàtic es llegeixin automàticament;
- els danys quedin localitzats i documentats amb fotografies;
- el client rebi un informe clar i honest.

## Flux principal

1. El client arriba al taller.
2. El recepcionista captura fotografies dels quatre pneumàtics i fa una volta de 360° al vehicle.
3. L'aplicació llegeix les dades, mesura la profunditat del dibuix i detecta danys.
4. Es genera un informe per al client i una fitxa d'entrada per al taller.

El recepcionista ha de dedicar menys de tres minuts de temps actiu per vehicle i no ha de necessitar formació prèvia. El temps de processament automàtic d'IA o OCR no compta dins d'aquest límit.

## Nivells i puntuació

### Nivell 1 — Desxifra el codi (100 punts, fàcil)

**Entrada:** text transcrit del flanc d'un pneumàtic.

Cal interpretar la informació del pneumàtic. Exemple: `205/55 R16 91V, DOT 3423`.

- `205`: amplada de 205 mm.
- `55`: perfil; l'alçada del flanc equival al 55% de l'amplada.
- `R`: construcció radial.
- `16`: diàmetre de llanta de 16 polzades.
- `91`: índex de càrrega; a l'exemple equival a 615 kg per pneumàtic.
- `V`: índex de velocitat; a l'exemple equival a 240 km/h.
- `3423`: data DOT, setmana 34 de 2023.

També és rellevant interpretar l'antiguitat del pneumàtic.

### Nivell 2 — Llegeix el flanc (200 punts, dificultat mitjana)

**Entrada:** fotografia real del flanc d'un pneumàtic.

Cal extreure i interpretar automàticament la mateixa informació del nivell 1 directament des de la imatge. S'ha de considerar la captura normal en un taller i la robustesa davant fotografies de baixa qualitat.

### Nivell 3 — Quant dibuix queda? (300 punts, difícil)

Cal mesurar en mil·límetres la profunditat del dibuix en tres zones:

- interior;
- centre;
- exterior.

Es poden utilitzar entre una i tres fotografies de la banda de rodament, seguint un protocol de captura definit per l'equip. Les mesures es compararan amb les d'un profundímetre físic.

Puntuació indicada:

- error mitjà de `0,5 mm` o menys: puntuació completa;
- error mitjà de fins a `1 mm`: puntuació parcial.

Pistes proporcionades pels organitzadors:

- testimonis de desgast de `1,6 mm`;
- vora daurada d'una moneda d'1 €, d'uns `3,5 mm`;
- llum rasant;
- LiDAR del mòbil;
- regles o plantilles com a referències físiques.

Es permet una referència física a la fotografia si és una operació viable per a un recepcionista. La tècnica de mesura encara no està decidida i s'haurà d'investigar i validar experimentalment.

Aquest nivell desempata la competició: en cas d'empat guanya l'equip amb menys error de mesura.

#### Semàfor de profunditat

Regla descrita:

- menys de `1,6 mm`: il·legal;
- de `1,6 mm` a menys de `3 mm`: canviar;
- de `3 mm` a menys de `4 mm`: planificar;
- a partir de `4 mm`: correcte.

Exemples del briefing:

- `1,2 mm`: il·legal;
- `2,2 mm`: canviar;
- `4 mm`: planificar;
- `8 mm`: correcte, pneumàtic nou.

Hi ha una contradicció a `4 mm`: la regla diu «correcte», però l'exemple diu «planificar». Cal confirmar el comportament exacte amb RODI.

### Nivell 4 — Informe per al client (200 punts, dificultat mitjana)

Cal generar un informe clar, útil i honest a partir dels resultats de la inspecció.

Exemple proporcionat:

- davanter esquerre: `4,8 mm`;
- davanter dret: `4,5 mm`;
- posterior esquerre: `2,7 mm`;
- posterior dret: `2,9 mm`;
- recomanació: canviar els pneumàtics de l'eix posterior.

L'informe ha de facilitar que el client entengui l'estat dels pneumàtics i les recomanacions del taller.

### Nivell 5 — La volta de 360° (400 punts, molt difícil)

Cal analitzar una inspecció de 360° del vehicle, detectar danys visibles i generar una fitxa d'entrada per al taller. Els danys han de quedar localitzats i documentats amb fotografies.

Exemples:

- ratllada al para-xocs davanter;
- cop a la porta posterior dreta;
- llanta posterior rascada.

Comparar l'estat del vehicle a l'entrada i a la sortida del taller és una funcionalitat extra.

## Sistema d'avaluació

Els nivells sumen un màxim de 1.200 punts:

| Component | Pes en la nota final |
| --- | ---: |
| Nivells superats, joc de prova privat i demo | 60% |
| Utilitat real, rapidesa per al recepcionista i claredat per al client | 20% |
| Qualitat tècnica, robustesa amb fotografies dolentes i codi clar | 10% |
| Presentació, claredat de la demo i respostes | 10% |

Els nivells 1, 2 i 3 es corregeixen automàticament amb un script. Els nivells 4 i 5 els valora el jurat.

El jurat està format per:

- Marc Pàmpols, responsable de Tecnologia;
- Esteban Fandos, desenvolupador Full Stack;
- Angel Baró, Departament de Projectes i IA.

## Recursos proporcionats

- Pneumàtics físics disponibles a la sala.
- Profundímetre per fer proves i obtenir mesures reals.
- Vídeos de 360° de vehicles amb els danys anotats.
- Equip Digital de RODI present durant el cap de setmana.
- Especialistes disponibles per resoldre dubtes sobre pneumàtics i el taller.
- Possibilitat de fer fotografies i experiments propis.

Els organitzadors recomanen fer tantes proves com sigui possible.

## Llibertat tecnològica declarada

- No cal una aplicació mòbil nativa; una web mòbil és suficient.
- El mòbil pot actuar únicament com a càmera.
- El processament es pot executar al portàtil o al núvol.
- Es poden utilitzar API d'IA, IA generativa i visió artificial clàssica.
- No es valora la quantitat de diners gastats.
- No és imprescindible una GPU.
- Es permeten models en CPU i serveis amb capa gratuïta.
- Es permeten referències físiques, monedes, regles o plantilles.
- Les API i els serveis utilitzats s'han de documentar al README.

No s'ha seleccionat cap stack tecnològic.

## Errors, robustesa i funcionalitat parcial

Si un nivell falla, es poden introduir dades manualment i continuar amb els següents. El nivell fallit no puntua, però els posteriors encara poden puntuar.

Les fotografies del joc privat es capturaran en condicions normals, similars a les reproduïbles a la sala. No s'exigeix perfecció i hi ha puntuació parcial, especialment al nivell 3.

Si la demo en directe falla, es poden presentar vídeos o captures de reserva. Els nivells 1–3 es corregeixen amb l'script i no depenen exclusivament de la demo.

Principi remarcat pels organitzadors: «Val més un nivell ben resolt que cinc a mitges».

## Privacitat i propietat

- El codi desenvolupat pertany a l'equip.
- Les dades proporcionades per RODI no es poden publicar ni reutilitzar fora de la HackEPS.
- Cal protegir dades privades, fotografies, vídeos i credencials.
- Cal confirmar l'autorització abans d'enviar dades privades a serveis externs.

## Lliurables obligatoris

1. Repositori amb el codi font.
2. README amb instruccions d'execució i serveis utilitzats.
3. Script de correcció que rep imatges i retorna un JSON per element.
4. Aplicació mòbil o web mòbil que funcioni realment.
5. Demo en directe de 5 a 10 minuts.
6. Tres minuts de preguntes del jurat.

És recomanable preparar un vídeo o captures de reserva.

El format exacte del JSON de l'avaluador encara no s'ha proporcionat. Es manté explícitament pendent i no s'ha d'inventar.
