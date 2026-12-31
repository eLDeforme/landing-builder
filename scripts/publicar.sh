#!/usr/bin/env bash
# Publica el editor con usuarios en tu propio servidor, por SSH.
#   scripts/publicar.sh            compila y publica (la primera vez pide los datos del administrador)
#   scripts/publicar.sh --volver   restaura la versión que estaba publicada antes
#   scripts/publicar.sh --acceso   genera un enlace para recuperar la cuenta de administrador
# Los datos del servidor se leen del entorno o de .env.publicar, que no se sube al repositorio:
#   LB_SERVIDOR=usuario@servidor   LB_URL=https://tu-dominio.cl/landing-builder/   LB_CLAVE=ruta de la clave SSH
# Las cuentas y el correo están en landing_builder_private/datos y nunca se reemplazan.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -f .env.publicar ]]; then source ./.env.publicar; fi
# Sin servidor o dirección se detiene aquí, antes de compilar o conectarse.
SERVIDOR=${LB_SERVIDOR:?Falta LB_SERVIDOR (usuario@servidor). Defínelo en .env.publicar}
CLAVE=${LB_CLAVE:-$HOME/.ssh/id_ed25519}
URL=${LB_URL:?Falta LB_URL (https://…/landing-builder/). Defínelo en .env.publicar}
WEB=public_html/landing-builder
PRIV=landing_builder_private
RESP=landing_builder_respaldos
SSH=(ssh -i "$CLAVE" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10)
# Sin entrada propia, ssh consumiría lo que se escribe para las preguntas del script.
remoto() { "${SSH[@]}" "$SERVIDOR" "$@" < /dev/null; }

administrador() {
  read -rp 'Correo del administrador: ' correo
  read -rp 'Nombre: ' nombre
  echo 'Abre este enlace para crear tu contraseña (sirve una vez, 24 horas):'
  remoto "php $PRIV/consola.php admin $(printf '%q %q' "$correo" "$nombre")"
}
if [[ ${1:-} == --acceso ]]; then administrador; exit; fi
if [[ ${1:-} == --volver ]]; then
  remoto "set -e; test -d $PRIV/anterior/web; rm -rf $PRIV/retirada; mv $WEB $PRIV/retirada; mv $PRIV/anterior/web $WEB
    if [ -d $PRIV/anterior/editor ]; then rm -rf $PRIV/editor; mv $PRIV/anterior/editor $PRIV/editor; fi
    if [ -d $PRIV/anterior/privado ]; then cp -r $PRIV/anterior/privado/. $PRIV/; fi"
  echo "Versión anterior restaurada en $URL"; exit
fi

LB_SIN_FUENTES=1 npm run build --silent -- --logLevel warn
paquete=$(mktemp -d); trap 'rm -rf "$paquete"' EXIT
mkdir -p "$paquete/$PRIV"
cp -r server/private/. runtime/private/PHPMailer runtime/private/mailer.php runtime/private/.htaccess "$paquete/$PRIV/"
cp -r dist "$paquete/$PRIV/editor"
cp public/brand.svg "$paquete/$PRIV/estaticos/"
cp node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2 "$paquete/$PRIV/estaticos/dm.woff2"
cp -r server/public "$paquete/web"

# Respaldo fechado de lo publicado, con cuentas y correo. Se conservan los cinco últimos.
remoto "set -e; umask 077; mkdir -p $RESP
  if [ -d $PRIV ] && [ -d $WEB ]; then
    tar -czf $RESP/$(date -u +%Y%m%d-%H%M%S).tar.gz --exclude=$PRIV/anterior --exclude=$PRIV/nueva --exclude=$PRIV/retirada --exclude=$PRIV/fuentes $WEB $PRIV
    ls -1 $RESP/*.tar.gz | sort -r | tail -n +6 | xargs -r rm --
  fi"

# La biblioteca de fuentes pesa unos 50 MB: solo se descarga y se sube cuando cambia su lista.
# No se borran las anteriores, para que --volver siga funcionando.
biblioteca=$(sha256sum scripts/fuentes.lock.json | cut -c1-16)
if [[ $(remoto "cat $PRIV/fuentes/version.txt 2>/dev/null || true") != "$biblioteca" ]]; then
  npm run fuentes --silent
  tar -C fuentes -cf - . | "${SSH[@]}" "$SERVIDOR" "mkdir -p -m 700 $PRIV/fuentes && tar -C $PRIV/fuentes --no-same-permissions -xf - && echo $biblioteca > $PRIV/fuentes/version.txt"
fi

# Todo se sube a una carpeta provisoria y se cambia al final, para no dejar una versión a medias.
remoto "rm -rf $PRIV/nueva && mkdir -p -m 700 $PRIV/nueva"
tar -C "$paquete" -cf - . | "${SSH[@]}" "$SERVIDOR" "tar -C $PRIV/nueva --no-same-permissions -xf -"
faltan=$(remoto "set -e; cd ~; N=$PRIV/nueva
  rm -rf $PRIV/anterior; mkdir -m 700 $PRIV/anterior
  if [ -d $PRIV/editor ]; then mv $PRIV/editor $PRIV/anterior/editor; fi
  mkdir $PRIV/anterior/privado
  for f in .htaccess PHPMailer consola.php estaticos mailer.php nucleo.php web.php; do
    if [ -e $PRIV/\$f ]; then cp -r $PRIV/\$f $PRIV/anterior/privado/; fi
  done
  cp -r \$N/$PRIV/. $PRIV/; chmod 700 $PRIV
  php $PRIV/consola.php preparar '$URL'
  if [ -d $WEB ]; then mv $WEB $PRIV/anterior/web; fi
  mv \$N/web $WEB; chmod 755 $WEB; chmod 644 $WEB/index.php $WEB/.htaccess; rm -rf \$N")
codigo=$(curl -s -o /dev/null -m 20 ${LB_CURL:-} -w '%{http_code}' "${URL}entrar")
if [[ $codigo != 200 ]]; then
  echo "La página de acceso respondió $codigo. Restauro la versión anterior." >&2
  "$0" --volver; exit 1
fi
echo "Publicado en $URL"
if [[ $faltan == 0 ]]; then
  if [[ -t 0 ]]; then administrador; else echo 'Falta el administrador: ejecuta scripts/publicar.sh --acceso en tu equipo.'; fi
fi
