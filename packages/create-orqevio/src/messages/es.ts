import type { Messages } from './types'

export const es: Messages = {
  help: (defaultName) => `Instala tu propia copia de Orqevio en tu cuenta de Cloudflare.

Uso:
  npx create-orqevio                   Instala una copia nueva
  npx create-orqevio@latest update     Actualiza tu copia a la última versión (tus datos se conservan)
  npx create-orqevio@latest recover    Genera un código nuevo para recuperar el acceso
  npx create-orqevio@latest uninstall  Borra tu copia y todo lo que contiene

Opciones:
  --name <nombre>   Nombre de la copia (por defecto, ${defaultName}). Forma parte de su dirección.
  --account <id>    Cuenta de Cloudflare que usar, si tienes varias (o CLOUDFLARE_ACCOUNT_ID)
  --lang <código>   Idioma de estos mensajes: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans o zh-Hant
  -h, --help        Muestra esta ayuda
  -v, --version     Muestra la versión de Orqevio que se instala

Necesitas una cuenta de Cloudflare (el plan gratuito basta). La primera vez se abrirá el
navegador para que inicies sesión.`,
  no: /^n/i,
  yesNo: '[S/n]',
  yes: /^s/i,
  noYes: '[s/N]',
  extraArgument: (arg) => `Sobra «${arg}».`,
  unknownOption: (option) => `No conozco la opción «${option}».`,
  missingValue: (option) => `«${option}» necesita un valor.`,
  unknownCommand: (command) => `No conozco la orden «${command}».`,
  dryRunOnlyForDeployRepo: '--dry-run solo vale con deploy-repo.',
  unknownLanguage: (language, available) => `No conozco el idioma «${language}». Usa uno de estos: ${available}.`,
  needsNode: (minimum, current) => `Necesitas Node ${minimum} o superior (tienes ${current}). Descárgalo en https://nodejs.org.`,
  askName: (defaultName) => `Nombre de la copia (${defaultName}): `,
  badName: (name) => `«${name}» no vale como nombre.`,
  nameRule: 'Usa de 1 a 50 letras minúsculas, números o guiones (sin guion al principio ni al final).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'instalar la copia', update: 'actualizar la copia', recover: 'recuperar el acceso a la copia', uninstall: 'desinstalar la copia' }[action]} «${name}»`,
  accountUnreachable: 'No he podido consultar tu cuenta de Cloudflare. Vuelve a intentarlo en unos minutos.',
  askUpdate: (name) => `Ya tienes una copia llamada «${name}». ¿La actualizo a esta versión? Tus datos se conservan.`,
  nothingChanged: 'No he cambiado nada. Para otra copia, usa otro nombre: npx create-orqevio --name <nombre>',
  copyNotFound: (name, installCommand) => `No encuentro una copia llamada «${name}» en esta cuenta. Para instalarla: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Tu cuenta de Cloudflare todavía no tiene R2 activado, y tu copia lo necesita para guardar los adjuntos.',
      `Actívalo en el panel, en R2 → Overview: ${dashboardUrl}`,
      'El uso incluido es gratis (10 GB de almacenamiento al mes), aunque Cloudflare puede pedirte un método de pago.',
      `Después, repite: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Inicia sesión en Cloudflare en el navegador que se va a abrir. Si no se abre, abre tú el enlace que aparece abajo…\n',
  signInFailed: (command) => `No se ha completado el inicio de sesión en Cloudflare. Si el navegador no se ha abierto, inicia sesión aparte con ${command}, abre el enlace que muestra y vuelve a ejecutar esta orden.`,
  noAccessToAccount: (account, accounts) => `Esta sesión no tiene acceso a la cuenta «${account}». Cuentas disponibles:\n${accounts}`,
  noAccounts: 'Tu sesión de Cloudflare no tiene ninguna cuenta disponible.',
  chooseAccountWithFlag: (accounts) => `Tienes varias cuentas de Cloudflare. Elige una con --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `Tienes varias cuentas de Cloudflare:\n${accounts}`,
  whichAccount: (count) => `¿Cuál uso? (1-${count}): `,
  deployFailed: '\nNo se ha podido desplegar. Revisa el mensaje de Wrangler de arriba; puedes repetir la orden sin perder nada.',
  workerAddress: (name) => `la dirección de tu Worker «${name}» (panel de Cloudflare → Workers y Pages)`,
  updated: (version, address) => `\nTu copia está actualizada a Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Tu copia de Orqevio está en marcha.',
      '',
      `  Dirección                ${address}`,
      `  Código de configuración  ${setupCode}`,
      '',
      'Ábrela, escribe el código y tu nombre. Orqevio te dará entonces tu clave de acceso:',
      'guárdala en tu gestor de contraseñas, porque es lo único que necesitas para entrar.',
      'El código deja de servir en cuanto reclames la copia.',
      '',
      'Más adelante:',
      `  ${updateCommand}    actualiza tu copia (tus datos se conservan)`,
      `  ${recoverCommand}   te da un código nuevo si pierdes la clave`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `No puedo leer wrangler.jsonc en esta carpeta: ${detail}`,
  badRepoName: (name) => `El nombre del Worker en wrangler.jsonc («${name}») no vale.`,
  settingSetupCode: 'Guardando un código de configuración nuevo en tu copia…',
  setupCodeFailed: '\nNo se ha podido cambiar el código. Revisa el mensaje de Wrangler de arriba.',
  recovered: (setupCode) =>
    [
      '',
      `Nuevo código de configuración: ${setupCode}`,
      '',
      'Abre tu copia, pulsa «¿Has perdido la clave?» y escribe este código para recibir una',
      'clave de acceso nueva. Se cerrarán todas las sesiones; tus datos y tu bóveda no cambian.',
      'Si alguien más pudo tener la clave, responde «Puede que alguien la tenga» para desconectar también a tus agentes.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Para desinstalar tienes que escribir el nombre de la copia: ejecuta este comando en una terminal.',
  nothingToUninstall: (name) => `No hay ninguna copia llamada «${name}» en esta cuenta: no hay nada que borrar.`,
  uninstallWarning: (name, bucket) =>
    [
      `Esto borra para siempre la copia «${name}» con todo lo que contiene:`,
      '  · su Worker, con tus espacios, documentos, bóveda y agentes;',
      `  · su bucket «${bucket}», con los adjuntos.`,
      'No se puede deshacer. Si quieres conservar la bóveda, exporta antes una copia cifrada desde ella.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Escribe «${name}» para confirmar: `,
  nothingDeleted: 'No se ha borrado nada.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `El bucket «${bucket}» todavía guarda adjuntos, y Cloudflare solo borra buckets vacíos. No se ha borrado nada.`,
      `Vacíalo de una de estas dos formas y vuelve a ejecutar ${retryCommand}:`,
      '  · en tu copia: Ajustes → Desinstalar Orqevio, que además borra el resto de sus datos;',
      `  · en el panel de Cloudflare: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nLa desinstalación no ha terminado. Revisa el mensaje de Wrangler de arriba; puedes volver a ejecutar el comando.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `La copia «${name}» está desinstalada: su Worker y su bucket ya no están en tu cuenta de Cloudflare.`,
      `Si no usas Wrangler para nada más, cierra la sesión con ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `El bucket «${bucket}» todavía guarda adjuntos, y Cloudflare solo borra buckets vacíos.`,
      'El instalador puede pedirle a tu copia que los borre: la autoriza desde tu cuenta de Cloudflare, sin necesidad de tu clave de acceso.',
      'Deja la respuesta en blanco si prefieres hacerlo de otra forma.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `El bucket «${bucket}» guarda sus 7 últimas copias diarias, las 7 últimas hechas por ti y la hecha antes de la última restauración; si lo conservas, una copia que vuelvas a instalar con el mismo nombre podrá restaurarlas. ¿Borrar también sus copias de seguridad?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `El bucket «${bucket}» todavía guarda copias de seguridad, y Cloudflare solo borra buckets vacíos.`,
      'El instalador puede pedirle a tu copia que las borre: la autoriza desde tu cuenta de Cloudflare, sin necesidad de tu clave de acceso.',
      'Deja la respuesta en blanco para hacerlo de otra forma.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `El bucket «${bucket}» todavía guarda copias de seguridad, y Cloudflare solo borra buckets vacíos. No se ha borrado nada.`,
      `Vacíalo en el panel de Cloudflare (R2 → ${bucket} → Settings → Empty Bucket) y vuelve a ejecutar ${retryCommand}.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Sus copias de seguridad siguen en el bucket «${bucket}». Para recuperarlas, instala una copia con el mismo nombre (${installCommand}) y restaura una en Ajustes → Copias de seguridad.`,
      `Para borrarlas, vacía y borra ese bucket en el panel de Cloudflare: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Dirección de tu copia (por ejemplo, https://${name}.<tu-subdominio>.workers.dev): `,
  badAddress: (address) => `«${address}» no es una dirección: usa la que abres en el navegador.`,
  notOrqevio: (origin) => `En ${origin} no responde ninguna copia de Orqevio.`,
  otherCopy: (origin, other, name) => `${origin} es la copia «${other}», no «${name}».`,
  copyUnreachable: (origin, detail) => `No he podido conectar con tu copia en ${origin} (${detail}). No se ha borrado nada.`,
  authorizingCopy: 'Autorizando a tu copia desde tu cuenta de Cloudflare y esperando su respuesta (unos segundos)…',
  waitingForCopy: (minutes) => `Tu copia todavía no ha recibido la autorización: a veces Cloudflare tarda unos minutos. Sigo esperando (hasta ${minutes} minutos); no se ha borrado nada todavía.`,
  notThisAccount: (origin, name) => `${origin} no es la copia «${name}» de esta cuenta de Cloudflare: no ha recibido la autorización. No se ha borrado nada.`,
  copyTooOld: (updateCommand) => `Tu copia es de una versión anterior que no sabe hacer esto. Actualízala con ${updateCommand} y vuelve a ejecutar este comando, o vacía el bucket desde la app o desde el panel.`,
  copyEmptied: 'Tu copia ha borrado sus datos y sus adjuntos.',
}
