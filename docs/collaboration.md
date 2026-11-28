# Metodologia de col·laboració

Metodologia lleugera per a quatre persones i els seus agents durant una hackató de 24 hores. L'objectiu és maximitzar paral·lelisme útil sense perdre temps en coordinació o integracions conflictives.

## Principis

1. **Una única font per cada fet.** `AGENTS.md` conté les regles dels agents; [challenge.md](challenge.md) el briefing; [requirements.md](requirements.md) la traçabilitat i els dubtes.
2. **Una persona o agent escriu un fitxer compartit alhora.** La resta revisa o treballa en àrees separades.
3. **Tasques petites amb evidència.** Cap tasca es considera llesta només perquè l'agent diu que ho està.
4. **Integració freqüent.** Branques curtes i canvis revisables redueixen conflictes durant les 24 hores.
5. **Els experiments físics tenen propietari humà.** Les mesures de referència, les fotos i els temps reals no es poden delegar completament a agents.
6. **Una funcionalitat robusta val més que cinc de fràgils.** La priorització ha de respectar l'avaluació i el desempat del nivell 3.

## Flux mínim de treball

No cal un sistema nou si l'equip ja disposa d'un tauler. Cada element només necessita quatre estats:

| Estat | Significat | Condició de sortida |
| --- | --- | --- |
| Pendent | Encara no està prou definit | Objectiu, owner i criteri d'acceptació clars |
| En curs | Una persona o agent hi treballa | Handoff i evidència disponibles |
| Revisió | Canvi acabat però no integrat | Verificació, revisió de diff i riscos superats |
| Integrat | Incorporat a la branca compartida | Merge confirmat i dependències informades |

Els bloquejos s'anoten a la tasca existent amb **responsable i següent acció**; no cal un document de status paral·lel.

## Contracte d'una tasca

Copiar només quan sigui útil:

```text
Objectiu:
Requisits: FR-__, NFR-__, ...
Owner:
Abast de fitxers:
Fora d'abast:
Inputs/dependències:
Dades sensibles o serveis externs:
Evidència esperada:
Merge gate:
```

El `merge gate` ha de ser observable, per exemple «prova focalitzada superada + diff revisat + cap dada privada».

## Repartiment del paral·lelisme

Els quatre membres no necessiten rols fixos durant tota la hackató. Per cada finestra de treball, convé cobrir aquestes responsabilitats:

- **Integració:** protegeix la branca compartida, resol conflictes i valida el flux complet.
- **Producte i UX:** comprova el temps del recepcionista, la claredat de l'informe i la demo.
- **Mesura i evidència física:** prepara captures, profundímetre, ground truth i mètriques.
- **Pipeline funcional:** implementa o investiga el nivell prioritzat amb proves reproduïbles.

Les responsabilitats poden rotar. Una mateixa persona pot cobrir-ne més d'una, però cada tasca ha de tenir un únic owner.

## Ús dels agents d'IA

### Entrada mínima per a un agent

- objectiu i requisits relacionats;
- fitxers que pot modificar;
- restriccions i dades prohibides;
- evidència que ha de retornar;
- dependències i estat de la branca.

No s'ha de carregar tot el repositori ni tot el briefing per defecte. `AGENTS.md` indica quin document canònic cal obrir per cada tipus de tasca.

### Handoff obligatori

```text
Resultat:
Fitxers canviats:
Verificació executada i resultat:
Evidència:
Riscos o supòsits:
Preguntes pendents:
Següent acció recomanada:
```

Un agent no ha d'afirmar que una prova ha passat si no l'ha executada.

## Git i worktrees

- Executar Git dins WSL a `/home/orillad/HACKEPS/rodi`.
- Mantenir la branca compartida en estat integrable.
- Fer branques curtes per funcionalitat, experiment, correcció o documentació.
- Utilitzar worktrees diferents quan diversos agents escriguin en paral·lel.
- Evitar que dues branques modifiquin simultàniament els mateixos fitxers compartits.
- Integrar primer els contractes compartits i després les implementacions dependents.
- No fer `commit`, `push`, rebase de branques compartides ni force-push automàticament.

Format suggerit per als commits humans:

```text
<type>(<scope>): <descripció imperativa>
```

Exemples: `docs(challenge): record scoring rules`, `test(tread): add gauge baselines`.

## Experiments físics

Cada experiment ha de poder respondre:

- quin requisit o hipòtesi valida;
- quin protocol de captura s'ha seguit;
- quin dispositiu i condicions s'han utilitzat;
- quin valor de profundímetre o anotació és el ground truth;
- quina mètrica i resultat s'han obtingut;
- si les dades es poden versionar o són privades.

La ubicació dels resultats es decidirà a la fase tècnica. No es crea ara un directori de dades ni un format d'experiment sense haver-ne definit la necessitat.

## Ús d'ECC

ECC `2.2.3` està instal·lat i habilitat al projecte com a plugin de Claude Code. La font oficial és [affaan-m/ECC](https://github.com/affaan-m/ECC).

### Aplicat en aquesta inicialització

| Component | Aplicació real |
| --- | --- |
| Agent `doc-updater` | Criteris de font única, rutes verificables i documentació fidel a l'estat real. No s'han creat codemaps perquè no hi ha codi. |
| Agent `agent-evaluator` | Passada independent final sobre exactitud, completesa, claredat, accionabilitat i concisió. |
| Skill `docs-governance` | Assignació d'un propietari canònic a cada tipus d'informació i eliminació de duplicacions. |
| Skill `context-and-decisions` | Separació entre fets, interpretacions pendents i decisions; no s'ha creat un `CONTEXT.md` o ADR buit. |
| Skill `team-agent-orchestration` | Tasques amb owner, abast, evidència i merge gate; versió reduïda del Kanban. |
| Skill `git-workflow` | Branques curtes, canvis revisables i regles de seguretat per a treball compartit. |

Els agents de revisió d'aquesta inicialització treballen només en lectura; l'agent principal és l'únic editor dels documents, de manera que no hi ha escriptures solapades.

En aquesta sessió, les definicions i rúbriques dels agents ECC s'han aplicat mitjançant subagents de Codex amb el mateix contracte de lectura. No s'ha invocat un procés natiu de Claude Code perquè l'executable `claude` no estava disponible al `PATH`; aquesta distinció evita afirmar una execució que no s'ha produït.

### Reservat per a fases posteriors

- `search-first` i `docs-lookup`: investigació tècnica basada en fonts primàries.
- `planner`: pla d'implementació després d'aprovar stack i arquitectura.
- `architect`: només durant la fase d'arquitectura autoritzada.
- `tdd-guide` / `tdd-workflow`: implementació guiada per proves.
- `code-reviewer` i revisors de llenguatge: després d'existir codi i stack.
- `security-reviewer` / `security-scan`: abans d'integrar serveis externs o gestionar dades privades.
- `e2e-runner` i `verification-loop`: fluxos integrats i tancament de nivells.
- `strategic-compact`: transicions entre investigació, planificació i implementació.

No s'han activat MCP nous, rules de llenguatge ni components d'ECC que no tinguin una necessitat concreta.

## Cadència recomanada

- **Inici de finestra:** triar prioritats, owners, dependències i merge gates.
- **Durant:** actualitzar només l'estat de la tasca i escalar bloquejos amb següent acció.
- **Abans d'integrar:** executar verificació focalitzada, revisar diff i revisar privacitat/seguretat quan pertoqui.
- **Abans de la demo:** assaig cronometrat, prova del flux complet i validació del material de reserva.

No es fixen durades rígides ni estimacions de programació manual; la cadència s'ha d'adaptar als experiments físics, la integració i la qualitat de l'evidència.
