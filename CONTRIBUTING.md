# Cómo aportar a Landing Builder

Gracias por ayudar a mejorar el proyecto.

## Problemas e ideas

Abre un *issue*. Si es un error, indica los pasos para repetirlo, qué esperabas que ocurriera, tu sistema y tu navegador. No publiques contraseñas, claves ni datos de clientes.

## Enviar cambios

1. Haz un *fork* y crea una rama para tu cambio. Si es grande, abre antes un *issue* para conversarlo.
2. Instala y abre el editor con `npm ci` y `npm run dev`. Necesitas Node.js 22.12 o posterior.
3. Comenta el código en español y explica el porqué cuando no sea evidente.
4. Comprueba el resultado:

   ```sh
   npm run build
   npm run format:check
   npx playwright install chromium --only-shell
   npm test
   ```

5. Abre un *pull request* que explique qué cambia y por qué. Agrega capturas si modificas la interfaz.

Las pruebas automáticas ayudan a revisar, pero no aprueban nada: cada cambio lo revisa y acepta eLDeforme antes de integrarlo a la versión original. En tu equipo o en tu *fork* puedes modificar el proyecto sin pedir aprobación, dentro de la [licencia](LICENSE.md).

## Licencia de los aportes

Al enviar un aporte confirmas que puedes compartirlo y aceptas que se distribuya bajo la [licencia del proyecto](LICENSE.md), que solo permite usos no comerciales.

Conservas los derechos sobre tu aporte. Además, autorizas a eLDeforme, titular del proyecto, a usarlo, modificarlo, distribuirlo y licenciarlo con cualquier fin, incluido el comercial, de forma gratuita, mundial, no exclusiva e irrevocable.
