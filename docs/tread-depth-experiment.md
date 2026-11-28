# Experiment de profunditat del dibuix

Estat: **baseline experimental integrada a l'API; validació física pendent**.

## Variant accessible: moneda d'1 euro

Els organitzadors proposen explícitament la vora daurada d'una moneda d'1 euro, d'uns `3,5 mm`, com a pista. La moneda completa té `23,25 mm` de diàmetre i pot actuar com a escala per intentar una estimació contínua. No s'ha de posar plana al costat del pneumàtic: cal inserir-la verticalment al solc perquè la goma n'oculti la part corresponent a la profunditat.

Protocol d'una captura:

1. Inserir la moneda fins al fons del solc, perpendicular a la superfície local.
2. Posar la càmera completament de cara a la moneda, sense perspectiva lateral, amb la lent aproximadament a l'altura de la superfície del pneumàtic; una vista des de dalt pot mostrar el fons del canal i produir un fals `0 mm`.
3. Enquadrar la moneda sencera i la línia del pneumàtic als dos costats.
4. Aplicar llum rasant, evitant zoom digital, reflexos forts i ombres sobre la vora inferior.
5. Repetir la captura a interior, centre i exterior.

Des de `backend`, provar una imatge amb:

```bash
python -m scripts.measure_coin \
  --image ../data/private/tread/coin-center.jpg \
  --output ../data/private/tread/coin-center-debug.jpg
```

La sortida inclou `depth_mm`, el cercle detectat, la línia de superfície i la confiança. La imatge `debug` dibuixa el cercle en verd i la superfície estimada en vermell: si no coincideixen visualment, la lectura no és vàlida. Aquesta heurística encara necessita una fotografia real per ajustar rotació, reflexos i textura del pneumàtic.

Una fotografia RGB normal no demostra profunditat mètrica. La baseline converteix la profunditat en una lectura observable mitjançant una sonda fina amb 16 franges de color úniques de `0,5 mm`. La superfície del pneumàtic oculta les franges inserides al solc; la primera franja visible dona una estimació quantitzada.

No s'ha d'afirmar precisió real fins a comparar captures de pneumàtics amb el profundímetre.

## Preparar la sonda

1. Imprimir [`assets/tread-probe.svg`](assets/tread-probe.svg) al `100%`, sense ajustar a pàgina.
2. Verificar que la barra de control mesura exactament `20 mm`.
3. Fixar la tira sobre plàstic prim i rígid; no canviar l'ordre dels colors.
4. Retallar la sonda a `4 mm` d'amplada i tallar la punta exactament a la línia inferior de la primera franja; qualsevol marge afegeix un error sistemàtic.
5. Confirmar amb RODI que aquesta referència física és admissible abans de dependre'n.

Si la impressió altera les franges o la sonda es flexiona, el protocol no és vàlid.

## Protocol de captura

Per cada pneumàtic:

1. Marcar un punt concret a interior, centre i exterior.
2. Inserir la sonda fins al fons del solc sense comprimir la goma.
3. Fer una fotografia macro amb la sonda perpendicular a la superfície local del pneumàtic i vertical dins del fotograma; utilitzar una guia física si és possible.
4. Utilitzar la càmera principal, sense zoom digital, amb focus a la sonda i llum rasant constant.
5. Repetir tres vegades retirant i recol·locant la sonda; descartar captures on la perpendicularitat no es pugui verificar.
6. Mesurar el mateix punt tres vegades amb profundímetre.
7. Fer servir la mediana de les tres lectures com a ground truth.

Les imatges reals i el manifest han d'anar a `data/private/tread/`, que no es versiona.

## Instal·lació

```bash
cd backend
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
```

## Proves sintètiques

```bash
cd backend
source .venv/bin/activate
python -m pytest tests/test_tread_probe.py tests/test_tread_metrics.py
```

Aquestes proves verifiquen el detector de colors, el contracte `TreadResult` i les mètriques. No demostren precisió física.

## Mesurar tres fotografies

Retalla cada fotografia perquè la sonda ocupi la major part del fotograma i mantén la punta a baix. Després executa:

```bash
cd backend
source .venv/bin/activate
python -m scripts.measure_tread \
  --inner ../data/private/tread/inner.jpg \
  --center ../data/private/tread/center.jpg \
  --outer ../data/private/tread/outer.jpg
```

L'ordre retorna el mateix `TreadResult` que consumirà l'API. Si els colors no són llegibles, falla explícitament en lloc d'inventar una mesura.

Aquesta baseline requereix **exactament tres fotografies**, una per zona. L'endpoint retorna un error estructurat si falta una captura o si la sonda no és llegible, perquè el frontend pugui oferir la correcció manual de `FR-09`.

## Provar el harness de mètriques

```bash
cd backend
source .venv/bin/activate
python -m scripts.evaluate_tread --manifest eval/tread_manifest.example.csv
```

El manifest real necessita, com a mínim:

```text
sample_id, tire_id, zone, ground_truth_mm, prediction_mm, failure_reason, split
```

No dividir fotos del mateix pneumàtic entre calibratge i test. El harness rebutja aquesta fuga i calcula el gate oficial només amb les files `test`; les files `calibration` es mostren separadament.

## Gates de l'equip

- `MAE ≤ 1,0 mm` i cobertura `≥ 90%`: baseline candidata a integrar.
- `MAE ≤ 0,5 mm`: candidat a puntuació completa.
- Tres captures del mateix punt amb rang `≤ 0,5 mm`: protocol repetible.
- Les captures sense una referència llegible compten com a fallades; no s'eliminen del denominador.

Si el mètode falla, cal canviar el protocol físic abans d'afegir ML. La vora daurada permet una comprovació visual aproximada al voltant de `3,5 mm`; qualsevol mesura contínua basada en la geometria completa de la moneda s'ha de validar contra el profundímetre.

## Integració API

La integració actual:

1. Decodificar els tres fitxers rebuts a `/api/analyze/tread`.
2. Assignar-los a `inner`, `center` i `outer` segons el protocol del frontend.
3. Cridar `measure_tread(images)`.
4. Retornar el mateix `TreadResult` amb `mock: false`.
5. Retorna un error estructurat si la sonda no es detecta; el frontend ha de mantenir el fallback manual.
