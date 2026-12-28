#!/bin/sh
# Publica en Railway la portada (../web) con la app React en /app/. Uso: sh deploy/deploy.sh
set -e
cd "$(dirname "$0")/.."
npm test && npm run build
OUT="$(mktemp -d)"
mkdir "$OUT/site"
cp deploy/Dockerfile deploy/Caddyfile "$OUT/"
(cd ../web && cp -r index.html inicio.html site.js styles.css logo.svg coin.svg fotos monedas "$OUT/site/")
cp -r dist "$OUT/site/app"
railway up "$OUT" --path-as-root --ci --project 47a19473-5777-43bb-8caf-8e4edc9005c8 --environment production --service ventigo-web
