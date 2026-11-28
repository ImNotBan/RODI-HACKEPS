# Experiment de profunditat del dibuix

Estat: **baseline experimental amb moneda d'1 € integrada a l'API; validació física pendent**.

## Referència física: moneda d'1 euro

Els organitzadors proposen explícitament la vora daurada d'una moneda d'1 euro, d'uns `3,5 mm`, com a pista. La moneda completa té `23,25 mm` de diàmetre i pot actuar com a escala per intentar una estimació contínua. No s'ha de posar plana al costat del pneumàtic: cal inserir-la verticalment al solc perquè la goma n'oculti la part corresponent a la profunditat.

Protocol d'una captura:

1. Inserir la moneda fins al fons del solc, perpendicular a la superfície local.
2. Posar la càmera completament de cara a la moneda, sense perspectiva lateral, amb la lent aproximadament a l'altura de la superfície del pneumàtic; una vista des de dalt pot mostrar el fons del canal i produir un fals `0 mm`.
3. Enquadrar la moneda sencera i la línia del pneumàtic als dos costats.
4. Aplicar llum rasant, evitant zoom digital, reflexos forts i ombres sobre la vora inferior.
5. Fer una sola captura del solc que es vol mesurar i repetir el protocol per a les zones interior, central i exterior.

Des de `backend`, provar una imatge amb:

```bash
python -m scripts.measure_coin \
  --image ../data/private/tread/coin-center.jpg \
  --output ../data/private/tread/coin-center-debug.jpg
```

La sortida inclou `depth_mm`, el cercle detectat, la línia de superfície i la confiança. La imatge `debug` dibuixa el cercle en verd i la superfície estimada en vermell: si no coincideixen visualment, la lectura no és vàlida. Aquesta heurística encara necessita una fotografia real per ajustar rotació, reflexos i textura del pneumàtic.

Una fotografia RGB normal no demostra profunditat mètrica. La baseline utilitza el diàmetre conegut de la moneda (`23,25 mm`) com a escala: detecta el cercle, estima la línia de la superfície del pneumàtic als dos costats i converteix la part oculta en mil·límetres.

No s'ha d'afirmar precisió real fins a comparar captures de pneumàtics amb el profundímetre.

## Preparar la captura

1. Utilitzar una moneda real d'1 € sense tapar-ne la vora exterior.
2. Inserir-la verticalment fins al fons del solc.
3. Mantenir la cara de la moneda paral·lela al sensor i la lent a l'altura de la superfície del pneumàtic.
4. Deixar visible el pneumàtic a banda i banda de la moneda perquè l'algoritme pugui estimar la línia de superfície.
5. Confirmar amb RODI que aquesta referència física és admissible abans de dependre'n.

Si la moneda queda inclinada, hi ha reflexos forts o no es veu la superfície als dos costats, la captura no és vàlida.

## Protocol de captura

Per cada pneumàtic:

1. Identificar, en aquest ordre, un solc representatiu de les zones interior, central i exterior.
2. A cada zona, inserir la moneda fins al fons sense comprimir la goma.
3. Fer una fotografia macro amb la moneda de cara, vertical i amb la lent a l'altura de la superfície local.
4. Utilitzar la càmera principal, sense zoom digital, amb focus a la moneda i llum rasant constant.
5. Per validar l'algoritme, repetir cada captura retirant i recol·locant la moneda; aquest pas de laboratori no forma part del flux normal de tres fotos.
6. Mesurar cadascun dels tres punts amb profundímetre i registrar-lo com a ground truth de la zona corresponent.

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
python -m pytest tests/test_tread_coin.py tests/test_tread_metrics.py
```

Aquestes proves verifiquen el detector de moneda i la geometria, el contracte `TreadResult` i les mètriques. No demostren precisió física.

## Mesurar les tres fotografies

Retalla la fotografia perquè la moneda i la superfície adjacent ocupin la major part del fotograma. Després executa:

```bash
cd backend
source .venv/bin/activate
python -m scripts.measure_tread \
  --inner ../data/private/tread/inner-coin.jpg \
  --center ../data/private/tread/center-coin.jpg \
  --outer ../data/private/tread/outer-coin.jpg
```

La comanda retorna el mateix `TreadResult` que consumirà l'API: `inner_mm`, `center_mm`, `outer_mm`, `minimum_mm`, `status` i `confidence`. El semàfor utilitza el mínim i la confiança agregada és la menor de les tres. Si en qualsevol zona no es detecten de manera fiable la moneda o la superfície, falla explícitament i identifica la zona en lloc d'inventar una mesura.

Aquesta baseline requereix **exactament tres fotografies** en ordre interior, centre i exterior. L'endpoint retorna un error estructurat si falta una captura o si una moneda no és llegible, perquè el frontend pugui oferir una nova captura. La correcció manual de `FR-09` continua pendent de definir (`Q-17`).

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

1. Validar que `/api/analyze/tread` rep exactament tres camps `files` en ordre interior, centre i exterior.
2. Decodificar les tres imatges i associar-les a la seva zona.
3. Detectar a cada foto la moneda d'1 € i la línia de superfície adjacent.
4. Cridar `measure_tread(images_by_zone)` i classificar la profunditat mínima.
5. Retornar el `TreadResult` agregat amb `mock: false`.
6. Retornar un error estructurat amb la zona afectada si la moneda o la superfície no es detecten; el frontend pot demanar una nova captura mentre la correcció manual de `FR-09` continuï pendent.
