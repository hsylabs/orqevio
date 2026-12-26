import type { Messages } from './types'

export const pl: Messages = {
  help: (defaultName) => `Instaluje Twoją własną instancję Orqevio na Twoim koncie Cloudflare.

Użycie:
  npx create-orqevio                   Instaluje nową instancję
  npx create-orqevio@latest update     Aktualizuje instancję do najnowszej wersji (dane zostają)
  npx create-orqevio@latest recover    Daje nowy kod do odzyskania dostępu
  npx create-orqevio@latest uninstall  Usuwa instancję wraz z całą zawartością

Opcje:
  --name <nazwa>    Nazwa instancji (domyślnie ${defaultName}). Jest częścią jej adresu.
  --account <id>    Konto Cloudflare do użycia, jeśli masz ich kilka (lub CLOUDFLARE_ACCOUNT_ID)
  --lang <kod>      Język tych komunikatów: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans lub zh-Hant
  -h, --help        Pokazuje tę pomoc
  -v, --version     Pokazuje instalowaną wersję Orqevio

Potrzebujesz konta Cloudflare (darmowy plan wystarczy). Za pierwszym razem otworzy się
przeglądarka, w której się zalogujesz.`,
  no: /^n/i,
  yesNo: '[T/n]',
  // Deleting backups needs a clear yes: «trzymaj» (keep them) must not count as one.
  yes: /^(t|tak|y|yes)[.!]?$/i,
  noYes: '[t/N]',
  extraArgument: (arg) => `Nieoczekiwany argument „${arg}”.`,
  unknownOption: (option) => `Nieznana opcja „${option}”.`,
  missingValue: (option) => `Opcja „${option}” wymaga wartości.`,
  unknownCommand: (command) => `Nieznane polecenie „${command}”.`,
  dryRunOnlyForDeployRepo: '--dry-run działa tylko z deploy-repo.',
  unknownLanguage: (language, available) => `Nieznany język „${language}”. Dostępne: ${available}.`,
  needsNode: (minimum, current) => `Potrzebujesz Node ${minimum} lub nowszego (masz ${current}). Pobierz go z https://nodejs.org.`,
  askName: (defaultName) => `Nazwa instancji (${defaultName}): `,
  badName: (name) => `„${name}” nie może być nazwą.`,
  nameRule: 'Użyj od 1 do 50 małych liter, cyfr lub myślników (bez myślnika na początku ani na końcu).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'Instalacja instancji', update: 'Aktualizacja instancji', recover: 'Odzyskiwanie dostępu do instancji', uninstall: 'Odinstalowywanie instancji' }[action]} „${name}”`,
  accountUnreachable: 'Nie udało się sprawdzić Twojego konta Cloudflare. Spróbuj ponownie za kilka minut.',
  askUpdate: (name) => `Masz już instancję o nazwie „${name}”. Zaktualizować ją do tej wersji? Dane zostaną zachowane.`,
  nothingChanged: 'Nic się nie zmieniło. Aby mieć kolejną instancję, użyj innej nazwy: npx create-orqevio --name <nazwa>',
  copyNotFound: (name, installCommand) => `Na tym koncie nie ma instancji o nazwie „${name}”. Aby ją zainstalować: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Na Twoim koncie Cloudflare usługa R2 nie jest jeszcze włączona, a instancja potrzebuje jej do przechowywania załączników.',
      `Włącz ją w panelu, w R2 → Overview: ${dashboardUrl}`,
      'Limit w cenie jest darmowy (10 GB miejsca miesięcznie), choć Cloudflare może poprosić o metodę płatności.',
      `Potem uruchom ponownie: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Zaloguj się do Cloudflare w przeglądarce, która zaraz się otworzy. Jeśli się nie otworzy, otwórz samodzielnie poniższy link…\n',
  signInFailed: (command) => `Logowanie do Cloudflare nie zostało ukończone. Jeśli przeglądarka się nie otworzyła, zaloguj się osobno poleceniem ${command}, otwórz wyświetlony link i uruchom to polecenie ponownie.`,
  noAccessToAccount: (account, accounts) => `Ta sesja nie ma dostępu do konta „${account}”. Dostępne konta:\n${accounts}`,
  noAccounts: 'W Twojej sesji Cloudflare nie ma żadnego dostępnego konta.',
  chooseAccountWithFlag: (accounts) => `Masz kilka kont Cloudflare. Wybierz jedno opcją --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `Masz kilka kont Cloudflare:\n${accounts}`,
  whichAccount: (count) => `Którego użyć? (1-${count}): `,
  deployFailed: '\nWdrożenie się nie powiodło. Sprawdź powyższy komunikat Wranglera; możesz uruchomić polecenie ponownie, nic nie stracisz.',
  workerAddress: (name) => `adres Twojego Workera „${name}” (panel Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nInstancja została zaktualizowana do Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Twoja instancja Orqevio działa.',
      '',
      `  Adres               ${address}`,
      `  Kod konfiguracyjny  ${setupCode}`,
      '',
      'Otwórz ją i wpisz kod oraz swoje imię. Orqevio poda Ci wtedy klucz dostępu:',
      'zapisz go w menedżerze haseł, bo do logowania potrzebujesz tylko jego.',
      'Kod przestaje działać, gdy tylko przejmiesz instancję na własność.',
      '',
      'Później:',
      `  ${updateCommand}    aktualizuje instancję (dane zostają zachowane)`,
      `  ${recoverCommand}   daje nowy kod, jeśli zgubisz klucz`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Nie można odczytać wrangler.jsonc w tym folderze: ${detail}`,
  badRepoName: (name) => `Nazwy Workera w wrangler.jsonc („${name}”) nie można użyć.`,
  settingSetupCode: 'Zapisywanie nowego kodu konfiguracyjnego w instancji…',
  setupCodeFailed: '\nNie udało się zmienić kodu. Sprawdź powyższy komunikat Wranglera.',
  recovered: (setupCode) =>
    [
      '',
      `Nowy kod konfiguracyjny: ${setupCode}`,
      '',
      'Otwórz swoją instancję, wybierz „Zgubiony klucz?” i wpisz ten kod, aby dostać nowy klucz dostępu.',
      'Wszystkie sesje zostaną wylogowane; dane i sejf się nie zmienią.',
      'Jeśli klucz mógł trafić do kogoś innego, wybierz „Ktoś inny może go mieć”, aby rozłączyć też agentów.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Aby odinstalować, trzeba wpisać nazwę instancji na potwierdzenie: uruchom to polecenie w terminalu.',
  nothingToUninstall: (name) => `Na tym koncie nie ma instancji o nazwie „${name}”, więc nie ma czego usuwać.`,
  uninstallWarning: (name, bucket) =>
    [
      `To usunie na zawsze instancję „${name}” wraz z całą zawartością:`,
      '  · jej Workera, z Twoimi przestrzeniami roboczymi, dokumentami, sejfem i agentami;',
      `  · jej bucket „${bucket}”, z załącznikami.`,
      'Tego nie da się cofnąć. Aby zachować sejf, najpierw wykonaj z niego zaszyfrowany eksport.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Wpisz „${name}”, aby potwierdzić: `,
  nothingDeleted: 'Niczego nie usunięto.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `W buckecie „${bucket}” nadal są załączniki, a Cloudflare usuwa tylko puste buckety. Niczego nie usunięto.`,
      `Opróżnij go na jeden z dwóch sposobów, a potem uruchom ponownie ${retryCommand}:`,
      '  · w swojej instancji: Ustawienia → Odinstaluj Orqevio, co usuwa też resztę jej danych;',
      `  · w panelu Cloudflare: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nDeinstalacja nie została ukończona. Sprawdź powyższy komunikat Wranglera; możesz uruchomić polecenie ponownie.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `Instancja „${name}” została odinstalowana: jej Workera i bucketu nie ma już na Twoim koncie Cloudflare.`,
      `Jeśli nie używasz Wranglera do niczego innego, wyloguj się poleceniem ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `W buckecie „${bucket}” nadal są załączniki, a Cloudflare usuwa tylko puste buckety.`,
      'Instalator może zlecić ich usunięcie Twojej instancji: autoryzuje ją z Twojego konta Cloudflare, bez potrzeby podawania klucza dostępu.',
      'Zostaw odpowiedź pustą, aby zrobić to w inny sposób.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `Bucket „${bucket}” przechowuje 7 ostatnich kopii dziennych, 7 ostatnich utworzonych przez Ciebie i tę sprzed ostatniego przywracania; jeśli go zachowasz, instancja zainstalowana ponownie pod tą samą nazwą będzie mogła je przywrócić. Usunąć też kopie zapasowe?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `W buckecie „${bucket}” nadal są kopie zapasowe, a Cloudflare usuwa tylko puste buckety.`,
      'Instalator może zlecić ich usunięcie Twojej instancji: autoryzuje ją z Twojego konta Cloudflare, bez potrzeby podawania klucza dostępu.',
      'Zostaw odpowiedź pustą, aby zrobić to w inny sposób.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `W buckecie „${bucket}” nadal są kopie zapasowe, a Cloudflare usuwa tylko puste buckety. Niczego nie usunięto.`,
      `Opróżnij go w panelu Cloudflare (R2 → ${bucket} → Settings → Empty Bucket), a potem uruchom ponownie ${retryCommand}.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Kopie zapasowe zostają w buckecie „${bucket}”. Aby je odzyskać, zainstaluj instancję pod tą samą nazwą (${installCommand}) i przywróć jedną z nich w sekcji Ustawienia → Kopie zapasowe.`,
      `Aby je usunąć, opróżnij i usuń ten bucket w panelu Cloudflare: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Adres Twojej instancji (np. https://${name}.<twoja-subdomena>.workers.dev): `,
  badAddress: (address) => `„${address}” to nie adres: podaj ten, który otwierasz w przeglądarce.`,
  notOrqevio: (origin) => `Pod adresem ${origin} nie odpowiada żadna instancja Orqevio.`,
  otherCopy: (origin, other, name) => `${origin} to instancja „${other}”, a nie „${name}”.`,
  copyUnreachable: (origin, detail) => `Nie udało się połączyć z instancją pod adresem ${origin} (${detail}). Niczego nie usunięto.`,
  authorizingCopy: 'Autoryzowanie instancji z Twojego konta Cloudflare i oczekiwanie na odpowiedź (kilka sekund)…',
  waitingForCopy: (minutes) => `Instancja nie otrzymała jeszcze autoryzacji: Cloudflare potrzebuje czasem kilku minut. Czekam dalej (maks. ${minutes} min); niczego jeszcze nie usunięto.`,
  notThisAccount: (origin, name) => `${origin} to nie jest instancja „${name}” z tego konta Cloudflare: nie otrzymała autoryzacji. Niczego nie usunięto.`,
  copyTooOld: (updateCommand) => `Ta instancja ma wcześniejszą wersję, która tego nie potrafi. Zaktualizuj ją poleceniem ${updateCommand} i uruchom to polecenie ponownie albo opróżnij bucket z aplikacji lub panelu.`,
  copyEmptied: 'Instancja usunęła swoje dane i załączniki.',
}
