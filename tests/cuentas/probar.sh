#!/usr/bin/env bash
# Prueba el sistema de usuarios completo en Docker: LiteSpeed, PHP 8.4, HTTPS y un buzón simulado.
# Usa el propio scripts/publicar.sh; un «ssh» de reemplazo dirige sus órdenes al contenedor.
# La red es interna: ningún mensaje sale del equipo.
set -euo pipefail
cd "$(dirname "$0")/../.."
IMG=lb-pruebas:lsphp84
# La imagen oficial no incluye SQLite. Se prepara una sola vez y queda en el equipo.
docker image inspect "$IMG" >/dev/null 2>&1 || docker build -q -t "$IMG" - >/dev/null <<'D'
FROM litespeedtech/openlitespeed:1.9.5-lsphp84
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends lsphp84-sqlite3 && rm -rf /var/lib/apt/lists/*
D
T=$(mktemp -d); N=lb-cuentas-$$
limpiar() { docker rm -f "$N-web" "$N-mail" >/dev/null 2>&1 || true; docker network rm "$N" >/dev/null 2>&1 || true; rm -rf "$T"; }
trap limpiar EXIT
mkdir -p "$T/tls" "$T/bin" "$T/sitio/public_html/landing-builder"
( cd "$T/tls"
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=CA de prueba' -keyout ca.key -out ca.crt
  openssl req -newkey rsa:2048 -nodes -subj '/CN=root.test' -keyout s.key -out s.csr
  printf 'subjectAltName=DNS:root.test,DNS:mail.test\n' > ext
  openssl x509 -req -in s.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 2 -extfile ext -out s.crt
  chmod 644 ./* ) 2>/dev/null
# Un WordPress simulado alrededor, y la versión anterior del editor para probar la restauración.
printf 'RewriteEngine On\nRewriteBase /\nRewriteRule ^index\\.php$ - [L]\nRewriteCond %%{REQUEST_FILENAME} !-f\nRewriteCond %%{REQUEST_FILENAME} !-d\nRewriteRule . /index.php [L]\n' > "$T/sitio/public_html/.htaccess"
echo '<?php echo "WORDPRESS";' > "$T/sitio/public_html/index.php"
echo VERSION-ANTERIOR > "$T/sitio/public_html/landing-builder/index.html"
# De fábrica, esta imagen permite tantos procesos como conexiones y se bloquea con visitas simultáneas,
# incluso con un PHP vacío. Se le da holgura para medir la aplicación y no la imagen.
docker run --rm --entrypoint cat "$IMG" /usr/local/lsws/conf/httpd_config.conf | sed 's#PHP_LSAPI_CHILDREN=10#PHP_LSAPI_CHILDREN=35#; s#member localhost {#member root.test {#; s#vhDomain              localhost, \*#vhDomain root.test#; s#/usr/local/lsws/admin/conf/webadmin.key#/tls/s.key#; s#/usr/local/lsws/admin/conf/webadmin.crt#/tls/s.crt#' > "$T/httpd.conf"
docker run --rm --entrypoint cat "$IMG" /usr/local/lsws/conf/templates/docker.conf | sed 's#$VH_ROOT/html/#$VH_ROOT/public_html/#; s#/root/.acme.sh/certs/$VH_NAME_ecc/$VH_NAME.key#/tls/s.key#; s#/root/.acme.sh/certs/$VH_NAME_ecc/fullchain.cer#/tls/s.crt#' > "$T/docker.conf"
echo 'openssl.cafile=/tls/ca.crt' > "$T/zz.ini"
docker network create --internal "$N" >/dev/null
docker run -d --name "$N-mail" --network "$N" --network-alias mail.test -v "$T/tls:/tls:ro" -e MP_SMTP_BIND_ADDR=0.0.0.0:587 -e MP_SMTP_TLS_CERT=/tls/s.crt -e MP_SMTP_TLS_KEY=/tls/s.key -e MP_SMTP_REQUIRE_STARTTLS=1 -e MP_SMTP_AUTH_ACCEPT_ANY=1 axllent/mailpit:v1.35.1 >/dev/null
docker run -d --name "$N-web" --network "$N" --network-alias root.test -v "$T/tls:/tls:ro" -v "$T/sitio:/src:ro" -v "$T/httpd.conf:/usr/local/lsws/conf/httpd_config.conf" -v "$T/docker.conf:/usr/local/lsws/conf/templates/docker.conf" -v "$T/zz.ini:/usr/local/lsws/lsphp84/etc/php/8.4/mods-available/zz.ini:ro" --entrypoint sh "$IMG" -c 'mkdir -p /var/www/vhosts/root.test && cp -r /src/. /var/www/vhosts/root.test/ && chown -R 3000:3000 /var/www/vhosts/root.test && ln -s /usr/local/lsws/lsphp84/bin/php /usr/local/bin/php && exec /entrypoint.sh' >/dev/null
ip() { docker inspect "$1" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'; }
WEB=$(ip "$N-web"); MAIL=$(ip "$N-mail")
printf '#!/bin/bash\n# Descarta las opciones y el servidor; ejecuta la orden como el usuario del sitio.\nwhile [[ $1 == -* ]]; do shift 2; done; shift\nexec docker exec -i -u 3000 -e HOME=/var/www/vhosts/root.test -w /var/www/vhosts/root.test %s-web bash -c "$*"\n' "$N" > "$T/bin/ssh"
chmod +x "$T/bin/ssh"
for _ in $(seq 40); do curl -sk -m 2 --resolve "root.test:443:$WEB" -o /dev/null https://root.test/ && break; sleep .25; done
export PATH="$T/bin:$PATH" LB_SERVIDOR=prueba LB_URL=https://root.test/landing-builder/ LB_CURL="-k --resolve root.test:443:$WEB"
# Sin terminal, como en GitHub, publicar.sh no pregunta por el administrador: solo avisa que falta.
scripts/publicar.sh < /dev/null > "$T/salida0" 2>&1 || { cat "$T/salida0"; exit 1; }
grep -q 'Falta el administrador' "$T/salida0" || { echo 'FALLO: no avisó que falta el administrador'; cat "$T/salida0"; exit 1; }
# Se crea aparte con --acceso, que sí acepta los datos por la entrada.
printf 'ana@root.test\nAna Pérez\n' | scripts/publicar.sh --acceso > "$T/salida" 2>&1 || { cat "$T/salida"; exit 1; }
ENLACE=$(grep -o 'https://root.test/landing-builder/clave?c=[a-f0-9]*' "$T/salida")
WEB=$WEB MAIL=$MAIL ENLACE=$ENLACE CAPTURAS=${CAPTURAS:-} node tests/cuentas/flujo.mjs || { docker exec "$N-web" sh -c 'tail -5 /usr/local/lsws/logs/stderr.log'; exit 1; }
# Volver a publicar conserva las cuentas y no pide otro administrador.
scripts/publicar.sh < /dev/null > "$T/salida2" 2>&1 || { cat "$T/salida2"; exit 1; }
if grep -q 'clave?c=' "$T/salida2"; then echo 'FALLO: pidió otro administrador'; exit 1; fi
echo 'ok  republicar conserva las cuentas'
# La biblioteca pesa decenas de MB: no debe subirse de nuevo ni entrar en los respaldos.
if grep -q 'Fuentes listas' "$T/salida2"; then echo 'FALLO: volvió a subir las fuentes'; exit 1; fi
if docker exec -u 3000 "$N-web" sh -c 'cd /var/www/vhosts/root.test && for f in landing_builder_respaldos/*.tar.gz; do tar -tzf "$f"; done | grep -q landing_builder_private/fuentes/'; then echo 'FALLO: las fuentes entraron al respaldo'; exit 1; fi
echo 'ok  la biblioteca de fuentes se sube una sola vez'
scripts/publicar.sh --volver >/dev/null; curl -s $LB_CURL "${LB_URL}entrar" | grep -q 'Entrar' && echo 'ok  restaurar la versión anterior'
