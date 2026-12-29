# Ifi Foglaló

Valós idejű, Honfoglaló-ihlette stratégiai bibliai kvízjáték React + Vite + TailwindCSS és Node.js + Express + Socket.io alapokon, valós Jármi–Papos 3D műholdas térképpel.

## 1 kattintásos ingyenes online deploy (Render.com)

1. Kattints ide: https://render.com/deploy?repo=https://github.com/mrfroxy555/ifi-foglalo
2. Jelentkezz be GitHub fiókkal (ingyenes `Free` csomag, bankkártya nem szükséges).
3. Kattints az **Apply** gombra — kb. 2 perc múlva elkészül a nyilvános HTTPS oldalad (pl. `https://ifi-foglalo.onrender.com`).
4. Nyisd meg a kivetítőn a `/host` oldalt (`https://<sajat-link>/host`), a csapatok pedig a QR-kóddal telefonról csatlakoznak!

## Testreszabás

- **Területek nevei / térkép:** `src/data/mapData.js`
- **Kérdésbank (bibliai + tippelős):** `src/data/questions.json`
- **Csapattagok és képek:** `src/data/players.js` és `public/avatars/`

## Helyi futtatás (opcionális)

```bash
npm install
npm run build
npm start
```
