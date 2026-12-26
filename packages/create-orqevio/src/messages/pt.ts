import type { Messages } from './types'

export const pt: Messages = {
  help: (defaultName) => `Instala sua própria cópia do Orqevio na sua conta da Cloudflare.

Uso:
  npx create-orqevio                   Instala uma nova cópia
  npx create-orqevio@latest update     Atualiza sua cópia para a versão mais recente (seus dados são mantidos)
  npx create-orqevio@latest recover    Gera um novo código para recuperar seu acesso
  npx create-orqevio@latest uninstall  Apaga sua cópia e tudo o que ela contém

Opções:
  --name <nome>     Nome da cópia (${defaultName} por padrão). Ele passa a fazer parte do endereço.
  --account <id>    Conta da Cloudflare a usar, se você tiver várias (ou CLOUDFLARE_ACCOUNT_ID)
  --lang <código>   Idioma destas mensagens: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans ou zh-Hant
  -h, --help        Mostra esta ajuda
  -v, --version     Mostra a versão do Orqevio que será instalada

Você precisa de uma conta da Cloudflare (o plano gratuito basta). Na primeira vez, o
navegador abre para você fazer login.`,
  no: /^n/i,
  yesNo: '[S/n]',
  yes: /^s/i,
  noYes: '[s/N]',
  extraArgument: (arg) => `Argumento inesperado: “${arg}”.`,
  unknownOption: (option) => `Opção desconhecida: “${option}”.`,
  missingValue: (option) => `A opção “${option}” precisa de um valor.`,
  unknownCommand: (command) => `O comando “${command}” não existe.`,
  dryRunOnlyForDeployRepo: '--dry-run só funciona com deploy-repo.',
  unknownLanguage: (language, available) => `O idioma “${language}” não está disponível. Use um destes: ${available}.`,
  needsNode: (minimum, current) => `Você precisa do Node ${minimum} ou mais recente (você tem o ${current}). Baixe em https://nodejs.org.`,
  askName: (defaultName) => `Nome da cópia (${defaultName}): `,
  badName: (name) => `“${name}” não pode ser usado como nome.`,
  nameRule: 'Use de 1 a 50 letras minúsculas, números ou hifens (sem hífen no início nem no fim).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'Instalando a cópia', update: 'Atualizando a cópia', recover: 'Recuperando o acesso à cópia', uninstall: 'Desinstalando a cópia' }[action]} “${name}”`,
  accountUnreachable: 'Não foi possível verificar sua conta da Cloudflare. Tente de novo em alguns minutos.',
  askUpdate: (name) => `Você já tem uma cópia chamada “${name}”. Quer atualizá-la para esta versão? Seus dados são mantidos.`,
  nothingChanged: 'Nada foi alterado. Para outra cópia, use outro nome: npx create-orqevio --name <nome>',
  copyNotFound: (name, installCommand) => `Não há nenhuma cópia chamada “${name}” nesta conta. Para instalá-la: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Sua conta da Cloudflare ainda não tem o R2 ativado, e sua cópia precisa dele para guardar os anexos.',
      `Ative-o no painel, em R2 → Overview: ${dashboardUrl}`,
      'O uso incluído é gratuito (10 GB de armazenamento por mês), embora a Cloudflare possa pedir uma forma de pagamento.',
      `Depois, execute de novo: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Faça login na Cloudflare no navegador que vai se abrir. Se ele não abrir, abra você mesmo o link que aparece abaixo…\n',
  signInFailed: (command) => `O login na Cloudflare não foi concluído. Se o navegador não abriu, faça login separadamente com ${command}, abra o link que ele mostrar e execute este comando de novo.`,
  noAccessToAccount: (account, accounts) => `Esta sessão não tem acesso à conta “${account}”. Contas disponíveis:\n${accounts}`,
  noAccounts: 'Sua sessão da Cloudflare não tem nenhuma conta disponível.',
  chooseAccountWithFlag: (accounts) => `Você tem várias contas da Cloudflare. Escolha uma com --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `Você tem várias contas da Cloudflare:\n${accounts}`,
  whichAccount: (count) => `Qual delas devo usar? (1-${count}): `,
  deployFailed: '\nO deploy falhou. Confira a mensagem do Wrangler acima; você pode executar o comando de novo sem perder nada.',
  workerAddress: (name) => `o endereço do seu Worker “${name}” (painel da Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nSua cópia foi atualizada para o Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Sua cópia do Orqevio já está no ar.',
      '',
      `  Endereço                ${address}`,
      `  Código de configuração  ${setupCode}`,
      '',
      'Abra-a e digite o código e seu nome. Em seguida, o Orqevio gera sua chave de acesso:',
      'guarde-a no seu gerenciador de senhas, porque ela é tudo de que você precisa para entrar.',
      'O código deixa de funcionar assim que você configurar a cópia.',
      '',
      'Mais tarde:',
      `  ${updateCommand}    atualiza sua cópia (seus dados são mantidos)`,
      `  ${recoverCommand}   gera um novo código se você perder a chave`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Não foi possível ler o wrangler.jsonc nesta pasta: ${detail}`,
  badRepoName: (name) => `O nome do Worker no wrangler.jsonc (“${name}”) não pode ser usado.`,
  settingSetupCode: 'Salvando um novo código de configuração na sua cópia…',
  setupCodeFailed: '\nNão foi possível alterar o código. Confira a mensagem do Wrangler acima.',
  recovered: (setupCode) =>
    [
      '',
      `Novo código de configuração: ${setupCode}`,
      '',
      'Abra sua cópia, escolha “Perdeu sua chave?” e digite este código para receber uma nova',
      'chave de acesso. Todas as sessões são encerradas; seus dados e seu cofre não mudam.',
      'Se outra pessoa pode ter tido a chave, responda “Talvez outra pessoa a tenha” para desconectar também seus agentes.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Para desinstalar, você precisa digitar o nome da cópia: execute este comando em um terminal.',
  nothingToUninstall: (name) => `Não há nenhuma cópia chamada “${name}” nesta conta: não há nada para apagar.`,
  uninstallWarning: (name, bucket) =>
    [
      `Isto apaga para sempre a cópia “${name}”, com tudo o que ela contém:`,
      '  · o Worker dela, com seus espaços, documentos, cofre e agentes;',
      `  · o bucket “${bucket}”, com os anexos.`,
      'Não pode ser desfeito. Para manter o cofre, exporte antes uma cópia criptografada dele.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Digite “${name}” para confirmar: `,
  nothingDeleted: 'Nada foi apagado.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `O bucket “${bucket}” ainda guarda anexos, e a Cloudflare só apaga buckets vazios. Nada foi apagado.`,
      `Esvazie-o de uma destas duas formas e execute ${retryCommand} de novo:`,
      '  · na sua cópia: Configurações → Desinstalar o Orqevio, que também apaga o resto dos dados dela;',
      `  · no painel da Cloudflare: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nA desinstalação não terminou. Confira a mensagem do Wrangler acima; você pode executar o comando de novo.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `A cópia “${name}” foi desinstalada: o Worker e o bucket dela não estão mais na sua conta da Cloudflare.`,
      `Se você não usa o Wrangler para mais nada, saia da sessão com ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `O bucket “${bucket}” ainda guarda anexos, e a Cloudflare só apaga buckets vazios.`,
      'O instalador pode pedir que a sua cópia os apague: ele a autoriza pela sua conta da Cloudflare, sem precisar da sua chave de acesso.',
      'Deixe a resposta em branco se preferir fazer de outra forma.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `O bucket “${bucket}” guarda os 7 últimos backups diários, os 7 últimos feitos por você e o feito antes da última restauração; se você o mantiver, uma cópia instalada de novo com o mesmo nome poderá restaurá-los. Apagar também os backups?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `O bucket “${bucket}” ainda guarda backups, e a Cloudflare só apaga buckets vazios.`,
      'O instalador pode pedir à sua cópia que os apague: ele a autoriza a partir da sua conta da Cloudflare, sem precisar da sua chave de acesso.',
      'Deixe a resposta em branco para fazer isso de outra forma.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `O bucket “${bucket}” ainda guarda backups, e a Cloudflare só apaga buckets vazios. Nada foi apagado.`,
      `Esvazie-o no painel da Cloudflare (R2 → ${bucket} → Settings → Empty Bucket) e execute ${retryCommand} de novo.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Os backups continuam no bucket “${bucket}”. Para recuperá-los, instale uma cópia com o mesmo nome (${installCommand}) e restaure um em Configurações → Backups.`,
      `Para apagá-los, esvazie e apague esse bucket no painel da Cloudflare: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Endereço da sua cópia (por exemplo, https://${name}.<seu-subdominio>.workers.dev): `,
  badAddress: (address) => `“${address}” não é um endereço: use o que você abre no navegador.`,
  notOrqevio: (origin) => `Nenhuma cópia do Orqevio responde em ${origin}.`,
  otherCopy: (origin, other, name) => `${origin} é a cópia “${other}”, não “${name}”.`,
  copyUnreachable: (origin, detail) => `Não foi possível falar com a sua cópia em ${origin} (${detail}). Nada foi apagado.`,
  authorizingCopy: 'Autorizando a sua cópia pela sua conta da Cloudflare e esperando a resposta dela (alguns segundos)…',
  waitingForCopy: (minutes) => `Sua cópia ainda não recebeu a autorização: às vezes a Cloudflare leva alguns minutos. Continuo esperando (até ${minutes} minutos); nada foi apagado ainda.`,
  notThisAccount: (origin, name) => `${origin} não é a cópia “${name}” desta conta da Cloudflare: ela não recebeu a autorização. Nada foi apagado.`,
  copyTooOld: (updateCommand) => `Sua cópia é de uma versão anterior que não sabe fazer isso. Atualize-a com ${updateCommand} e execute este comando de novo, ou esvazie o bucket pelo app ou pelo painel.`,
  copyEmptied: 'Sua cópia apagou os dados e os anexos.',
}
