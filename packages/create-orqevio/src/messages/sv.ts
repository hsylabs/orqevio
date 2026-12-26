import type { Messages } from './types'

export const sv: Messages = {
  help: (defaultName) => `Installerar din egen instans av Orqevio i ditt Cloudflare-konto.

Användning:
  npx create-orqevio                   Installera en ny instans
  npx create-orqevio@latest update     Uppdatera din instans till den senaste versionen (dina data behålls)
  npx create-orqevio@latest recover    Få en ny kod för att återfå åtkomsten
  npx create-orqevio@latest uninstall  Radera din instans och allt i den

Alternativ:
  --name <namn>     Instansens namn (${defaultName} som standard). Det blir en del av adressen.
  --account <id>    Cloudflare-konto att använda, om du har flera (eller CLOUDFLARE_ACCOUNT_ID)
  --lang <kod>      Språk för de här meddelandena: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans eller zh-Hant
  -h, --help        Visa den här hjälpen
  -v, --version     Visa vilken version av Orqevio som installeras

Du behöver ett Cloudflare-konto (gratisplanen räcker). Första gången öppnas
din webbläsare så att du kan logga in.`,
  no: /^n/i,
  yesNo: '[J/n]',
  yes: /^(j|ja|y|yes)$/i,
  noYes: '[j/N]',
  extraArgument: (arg) => `Oväntat argument: ”${arg}”.`,
  unknownOption: (option) => `Okänt alternativ: ”${option}”.`,
  missingValue: (option) => `”${option}” behöver ett värde.`,
  unknownCommand: (command) => `Okänt kommando: ”${command}”.`,
  dryRunOnlyForDeployRepo: '--dry-run fungerar bara med deploy-repo.',
  unknownLanguage: (language, available) => `Okänt språk: ”${language}”. Använd något av: ${available}.`,
  needsNode: (minimum, current) => `Du behöver Node ${minimum} eller senare (du har ${current}). Hämta det på https://nodejs.org.`,
  askName: (defaultName) => `Instansens namn (${defaultName}): `,
  badName: (name) => `”${name}” kan inte användas som namn.`,
  nameRule: 'Använd 1 till 50 tecken: små bokstäver (a–z), siffror eller bindestreck (inget bindestreck i början eller slutet).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'Installerar', update: 'Uppdaterar', recover: 'Återfår åtkomsten till', uninstall: 'Avinstallerar' }[action]} instansen ”${name}”`,
  accountUnreachable: 'Det gick inte att kontrollera ditt Cloudflare-konto. Försök igen om några minuter.',
  askUpdate: (name) => `Du har redan en instans som heter ”${name}”. Vill du uppdatera den till den här versionen? Dina data behålls.`,
  nothingChanged: 'Inget har ändrats. Vill du ha en instans till, använd ett annat namn: npx create-orqevio --name <namn>',
  copyNotFound: (name, installCommand) => `Det finns ingen instans som heter ”${name}” i det här kontot. Så här installerar du den: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'R2 är inte aktiverat i ditt Cloudflare-konto ännu, och din instans behöver det för att lagra bilagor.',
      `Aktivera det i Cloudflare-panelen, under R2 → Overview: ${dashboardUrl}`,
      'Den inkluderade användningen är gratis (10 GB lagring i månaden), men Cloudflare kan be om en betalningsmetod.',
      `Kör sedan igen: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Logga in på Cloudflare i webbläsaren som snart öppnas. Om den inte öppnas kan du själv öppna länken nedan…\n',
  signInFailed: (command) => `Inloggningen på Cloudflare slutfördes inte. Om webbläsaren inte öppnades kan du logga in separat med ${command}, öppna länken som visas och köra det här kommandot igen.`,
  noAccessToAccount: (account, accounts) => `Den här sessionen har inte åtkomst till kontot ”${account}”. Tillgängliga konton:\n${accounts}`,
  noAccounts: 'Din Cloudflare-session har inget tillgängligt konto.',
  chooseAccountWithFlag: (accounts) => `Du har flera Cloudflare-konton. Välj ett med --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `Du har flera Cloudflare-konton:\n${accounts}`,
  whichAccount: (count) => `Vilket ska användas? (1-${count}): `,
  deployFailed: '\nDriftsättningen misslyckades. Se Wranglers meddelande ovan; du kan köra kommandot igen utan att förlora något.',
  workerAddress: (name) => `adressen till din Worker ”${name}” (Cloudflare-panelen → Workers & Pages)`,
  updated: (version, address) => `\nDin instans har uppdaterats till Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Din instans av Orqevio är igång.',
      '',
      `  Adress            ${address}`,
      `  Installationskod  ${setupCode}`,
      '',
      'Öppna den och ange koden och ditt namn. Sedan ger Orqevio dig din åtkomstnyckel:',
      'spara den i din lösenordshanterare, för den är allt du behöver för att logga in.',
      'Koden slutar fungera så snart du har konfigurerat instansen.',
      '',
      'Senare:',
      `  ${updateCommand}    uppdaterar din instans (dina data behålls)`,
      `  ${recoverCommand}   ger dig en ny kod om du tappar bort nyckeln`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Det går inte att läsa wrangler.jsonc i den här mappen: ${detail}`,
  badRepoName: (name) => `Worker-namnet i wrangler.jsonc (”${name}”) kan inte användas.`,
  settingSetupCode: 'Sparar en ny installationskod i din instans…',
  setupCodeFailed: '\nKoden kunde inte ändras. Se Wranglers meddelande ovan.',
  recovered: (setupCode) =>
    [
      '',
      `Ny installationskod: ${setupCode}`,
      '',
      'Öppna din instans, välj ”Har du tappat bort nyckeln?” och ange koden för att få en ny åtkomstnyckel.',
      'Alla sessioner loggas ut; dina data och ditt valv ändras inte.',
      'Om någon annan kan ha haft nyckeln, svara ”Någon annan kan ha den” så kopplas även dina agenter från.',
    ].join('\n'),
  uninstallNeedsTerminal: 'När du avinstallerar skriver du instansens namn för att bekräfta: kör det här kommandot i en terminal.',
  nothingToUninstall: (name) => `Det finns ingen instans som heter ”${name}” i det här kontot, så det finns inget att radera.`,
  uninstallWarning: (name, bucket) =>
    [
      `Det här raderar instansen ”${name}” permanent, med allt som finns i den:`,
      '  · dess Worker, med dina arbetsytor, dokument, ditt valv och dina agenter;',
      `  · dess bucket ”${bucket}”, med bilagorna.`,
      'Det går inte att ångra. Om du vill behålla valvet, exportera det först krypterat därifrån.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Skriv ”${name}” för att bekräfta: `,
  nothingDeleted: 'Inget raderades.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `Bucketen ”${bucket}” innehåller fortfarande bilagor, och Cloudflare raderar bara tomma buckets. Inget raderades.`,
      `Töm den på något av de här två sätten och kör sedan ${retryCommand} igen:`,
      '  · i din instans: Inställningar → Avinstallera Orqevio, som också raderar resten av instansens data;',
      `  · i Cloudflare-panelen: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nAvinstallationen slutfördes inte. Se Wranglers meddelande ovan; du kan köra kommandot igen.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `Instansen ”${name}” har avinstallerats: dess Worker och bucket är borta från ditt Cloudflare-konto.`,
      `Om du inte använder Wrangler till något annat kan du logga ut med ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `Bucketen ”${bucket}” innehåller fortfarande bilagor, och Cloudflare raderar bara tomma buckets.`,
      'Installationsprogrammet kan låta din instans radera dem: det auktoriserar instansen från ditt Cloudflare-konto, utan att din åtkomstnyckel behövs.',
      'Lämna svaret tomt för att göra på något annat sätt.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `Bucketen ”${bucket}” har kvar sina 7 senaste dagliga säkerhetskopior, de 7 senaste som du själv har skapat och den som gjordes före den senaste återställningen; behåller du den kan en instans som du installerar igen med samma namn återställa dem. Ska säkerhetskopiorna raderas också?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `Bucketen ”${bucket}” innehåller fortfarande säkerhetskopior, och Cloudflare raderar bara tomma buckets.`,
      'Installationsprogrammet kan låta din instans radera dem: det auktoriserar instansen från ditt Cloudflare-konto, utan att din åtkomstnyckel behövs.',
      'Lämna svaret tomt för att göra på något annat sätt.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `Bucketen ”${bucket}” innehåller fortfarande säkerhetskopior, och Cloudflare raderar bara tomma buckets. Inget raderades.`,
      `Töm den i Cloudflare-panelen (R2 → ${bucket} → Settings → Empty Bucket) och kör sedan ${retryCommand} igen.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Säkerhetskopiorna ligger kvar i bucketen ”${bucket}”. Vill du få tillbaka dem, installera en instans med samma namn (${installCommand}) och återställ en under Inställningar → Säkerhetskopior.`,
      `Vill du radera dem, töm och radera bucketen i Cloudflare-panelen: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Adressen till din instans (till exempel https://${name}.<din-subdomän>.workers.dev): `,
  badAddress: (address) => `”${address}” är ingen adress: använd den som du öppnar i webbläsaren.`,
  notOrqevio: (origin) => `Ingen instans av Orqevio svarar på ${origin}.`,
  otherCopy: (origin, other, name) => `${origin} är instansen ”${other}”, inte ”${name}”.`,
  copyUnreachable: (origin, detail) => `Det gick inte att nå din instans på ${origin} (${detail}). Inget raderades.`,
  authorizingCopy: 'Auktoriserar din instans från ditt Cloudflare-konto och väntar på att den ska svara (några sekunder)…',
  waitingForCopy: (minutes) => `Din instans har inte fått auktoriseringen ännu: ibland tar det några minuter hos Cloudflare. Väntar fortfarande (upp till ${minutes} minuter); inget har raderats än.`,
  notThisAccount: (origin, name) => `${origin} är inte instansen ”${name}” i det här Cloudflare-kontot: den tog inte emot auktoriseringen. Inget raderades.`,
  copyTooOld: (updateCommand) => `Din instans har en tidigare version som inte klarar det här. Uppdatera den med ${updateCommand} och kör det här kommandot igen, eller töm bucketen från appen eller Cloudflare-panelen.`,
  copyEmptied: 'Din instans har raderat sina data och bilagor.',
}
