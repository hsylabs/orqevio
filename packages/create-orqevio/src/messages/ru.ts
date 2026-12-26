import type { Messages } from './types'

export const ru: Messages = {
  help: (defaultName) => `Устанавливает ваш собственный экземпляр Orqevio в вашем аккаунте Cloudflare.

Использование:
  npx create-orqevio                   Установить новый экземпляр
  npx create-orqevio@latest update     Обновить экземпляр до последней версии (данные сохраняются)
  npx create-orqevio@latest recover    Получить новый код для восстановления доступа
  npx create-orqevio@latest uninstall  Удалить экземпляр и всё, что в нём есть

Параметры:
  --name <имя>      Имя экземпляра (по умолчанию ${defaultName}). Входит в его адрес.
  --account <id>    Аккаунт Cloudflare, если у вас их несколько (или CLOUDFLARE_ACCOUNT_ID)
  --lang <код>      Язык этих сообщений: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans или zh-Hant
  -h, --help        Показать эту справку
  -v, --version     Показать, какую версию Orqevio установит эта программа

Нужен аккаунт Cloudflare (достаточно бесплатного тарифа). В первый раз откроется
браузер, чтобы вы могли войти.`,
  no: /^(н|n|отмен|стоп|да нет)/i,
  yesNo: '[Д/н]',
  yes: /^(да|д|yes|y)[.!]?$/i,
  noYes: '[д/Н]',
  extraArgument: (arg) => `Лишний аргумент: «${arg}».`,
  unknownOption: (option) => `Неизвестный параметр «${option}».`,
  missingValue: (option) => `Для «${option}» нужно указать значение.`,
  unknownCommand: (command) => `Неизвестная команда «${command}».`,
  dryRunOnlyForDeployRepo: '--dry-run работает только с deploy-repo.',
  unknownLanguage: (language, available) => `Неизвестный язык «${language}». Доступные: ${available}.`,
  needsNode: (minimum, current) => `Нужен Node ${minimum} или новее (у вас ${current}). Скачайте его на https://nodejs.org.`,
  askName: (defaultName) => `Имя экземпляра (${defaultName}): `,
  badName: (name) => `«${name}» не подходит в качестве имени.`,
  nameRule: 'Нужно от 1 до 50 строчных латинских букв, цифр или дефисов (без дефиса в начале и в конце).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'Установка экземпляра', update: 'Обновление экземпляра', recover: 'Восстановление доступа к экземпляру', uninstall: 'Удаление экземпляра' }[action]} «${name}»`,
  accountUnreachable: 'Не удалось проверить ваш аккаунт Cloudflare. Повторите попытку через несколько минут.',
  askUpdate: (name) => `У вас уже есть экземпляр «${name}». Обновить его до этой версии? Данные сохранятся.`,
  nothingChanged: 'Ничего не изменено. Чтобы установить ещё один экземпляр, укажите другое имя: npx create-orqevio --name <имя>',
  copyNotFound: (name, installCommand) => `В этом аккаунте нет экземпляра «${name}». Чтобы установить его: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'В вашем аккаунте Cloudflare ещё не включён R2, а он нужен экземпляру для хранения вложений.',
      `Включите его в панели управления, в разделе R2 → Overview: ${dashboardUrl}`,
      'Входящий в тариф объём бесплатен (10 ГБ места в месяц), хотя Cloudflare может попросить указать способ оплаты.',
      `Затем запустите снова: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Войдите в Cloudflare в браузере, который сейчас откроется. Если он не откроется, откройте ссылку ниже сами…\n',
  signInFailed: (command) => `Вход в Cloudflare не завершён. Если браузер не открылся, войдите отдельно командой ${command}, откройте показанную ссылку и запустите эту команду ещё раз.`,
  noAccessToAccount: (account, accounts) => `У этого сеанса нет доступа к аккаунту «${account}». Доступные аккаунты:\n${accounts}`,
  noAccounts: 'В вашем сеансе Cloudflare нет доступных аккаунтов.',
  chooseAccountWithFlag: (accounts) => `У вас несколько аккаунтов Cloudflare. Выберите один параметром --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `У вас несколько аккаунтов Cloudflare:\n${accounts}`,
  whichAccount: (count) => `Какой использовать? (1-${count}): `,
  deployFailed: '\nРазвёртывание не удалось. Проверьте сообщение Wrangler выше; команду можно запустить ещё раз, ничего не потеряв.',
  workerAddress: (name) => `адрес вашего Worker «${name}» (панель Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nЭкземпляр обновлён до Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Ваш экземпляр Orqevio запущен и работает.',
      '',
      `  Адрес          ${address}`,
      `  Код настройки  ${setupCode}`,
      '',
      'Откройте его и введите код и своё имя. После этого Orqevio выдаст вам ключ доступа:',
      'сохраните его в менеджере паролей, потому что для входа нужен только он.',
      'Код перестанет действовать, как только вы закрепите экземпляр за собой.',
      '',
      'Потом:',
      `  ${updateCommand}    обновит экземпляр (данные сохранятся)`,
      `  ${recoverCommand}   выдаст новый код, если вы потеряете ключ`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Не удаётся прочитать wrangler.jsonc в этой папке: ${detail}`,
  badRepoName: (name) => `Имя Worker в wrangler.jsonc («${name}») использовать нельзя.`,
  settingSetupCode: 'Сохраняем новый код настройки в вашем экземпляре…',
  setupCodeFailed: '\nНе удалось изменить код. Проверьте сообщение Wrangler выше.',
  recovered: (setupCode) =>
    [
      '',
      `Новый код настройки: ${setupCode}`,
      '',
      'Откройте свой экземпляр, выберите «Потеряли ключ?» и введите этот код, чтобы получить новый ключ доступа.',
      'Все сеансы будут завершены; данные и хранилище не изменятся.',
      'Если ключ мог оказаться у кого-то другого, выберите «Возможно, ключ есть у кого-то ещё», чтобы отключить и агентов.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Для удаления нужно подтвердить его, введя имя экземпляра: запустите эту команду в терминале.',
  nothingToUninstall: (name) => `В этом аккаунте нет экземпляра «${name}», так что удалять нечего.`,
  uninstallWarning: (name, bucket) =>
    [
      `Это навсегда удалит экземпляр «${name}» со всем содержимым:`,
      '  · его Worker с вашими рабочими пространствами, документами, хранилищем и агентами;',
      `  · его бакет «${bucket}» с вложениями.`,
      'Отменить это нельзя. Чтобы сохранить хранилище, сначала сделайте из него зашифрованный экспорт.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Введите «${name}» для подтверждения: `,
  nothingDeleted: 'Ничего не удалено.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `В бакете «${bucket}» всё ещё лежат вложения, а Cloudflare удаляет только пустые бакеты. Ничего не удалено.`,
      `Очистите его одним из двух способов, а затем снова запустите ${retryCommand}:`,
      '  · в своём экземпляре: Настройки → Удаление Orqevio — там удалятся и остальные его данные;',
      `  · в панели Cloudflare: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nУдаление не завершено. Проверьте сообщение Wrangler выше; команду можно запустить ещё раз.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `Экземпляр «${name}» удалён: его Worker и бакета больше нет в вашем аккаунте Cloudflare.`,
      `Если Wrangler вам больше ни для чего не нужен, выйдите из учётной записи командой ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `В бакете «${bucket}» всё ещё лежат вложения, а Cloudflare удаляет только пустые бакеты.`,
      'Установщик может поручить их удаление вашему экземпляру: он авторизует экземпляр из вашего аккаунта Cloudflare, ключ доступа не понадобится.',
      'Оставьте ответ пустым, чтобы сделать это другим способом.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `В бакете «${bucket}» хранятся 7 последних ежедневных резервных копий, 7 последних, созданных вами, и копия, сделанная перед последним восстановлением; если его оставить, экземпляр, установленный заново с тем же именем, сможет их восстановить. Удалить и резервные копии?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `В бакете «${bucket}» всё ещё лежат резервные копии, а Cloudflare удаляет только пустые бакеты.`,
      'Установщик может поручить их удаление вашему экземпляру: он авторизует экземпляр из вашего аккаунта Cloudflare, ключ доступа не понадобится.',
      'Оставьте ответ пустым, чтобы сделать это другим способом.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `В бакете «${bucket}» всё ещё лежат резервные копии, а Cloudflare удаляет только пустые бакеты. Ничего не удалено.`,
      `Очистите его в панели Cloudflare (R2 → ${bucket} → Settings → Empty Bucket), а затем снова запустите ${retryCommand}.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Резервные копии остаются в бакете «${bucket}». Чтобы вернуть их, установите экземпляр с тем же именем (${installCommand}) и восстановите одну из них в разделе Настройки → Резервные копии.`,
      `Чтобы удалить их, очистите и удалите этот бакет в панели Cloudflare: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Адрес вашего экземпляра (например, https://${name}.<ваш-поддомен>.workers.dev): `,
  badAddress: (address) => `«${address}» — это не адрес: укажите тот, что открываете в браузере.`,
  notOrqevio: (origin) => `По адресу ${origin} не отвечает ни один экземпляр Orqevio.`,
  otherCopy: (origin, other, name) => `${origin} — это экземпляр «${other}», а не «${name}».`,
  copyUnreachable: (origin, detail) => `Не удалось связаться с экземпляром по адресу ${origin} (${detail}). Ничего не удалено.`,
  authorizingCopy: 'Авторизуем экземпляр из вашего аккаунта Cloudflare и ждём ответа (несколько секунд)…',
  waitingForCopy: (minutes) => `Экземпляр ещё не получил авторизацию: иногда Cloudflare требуется несколько минут. Продолжаем ждать (до ${minutes} мин); пока ничего не удалено.`,
  notThisAccount: (origin, name) => `${origin} — это не экземпляр «${name}» из этого аккаунта Cloudflare: авторизацию он не получил. Ничего не удалено.`,
  copyTooOld: (updateCommand) => `У вашего экземпляра более ранняя версия, которая так не умеет. Обновите его командой ${updateCommand} и запустите эту команду ещё раз или очистите бакет из приложения либо из панели управления.`,
  copyEmptied: 'Экземпляр удалил свои данные и вложения.',
}
