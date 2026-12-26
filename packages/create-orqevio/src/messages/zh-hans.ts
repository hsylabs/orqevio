import type { Messages } from './types'

// Chinese characters take two columns in a terminal: labels are padded so the values line up.
export const zhHans: Messages = {
  help: (defaultName) => `在你的 Cloudflare 账户中安装一个属于你自己的 Orqevio 实例。

用法：
  npx create-orqevio                   安装一个新实例
  npx create-orqevio@latest update     将实例更新到最新版本（数据会保留）
  npx create-orqevio@latest recover    获取一个新的设置码，用于恢复访问
  npx create-orqevio@latest uninstall  删除你的实例及其中的全部内容

选项：
  --name <名称>     实例名称（默认为 ${defaultName}）。它是实例地址的一部分。
  --account <id>    要使用的 Cloudflare 账户（如果你有多个；也可用 CLOUDFLARE_ACCOUNT_ID）
  --lang <代码>     本安装程序消息的语言：en、es、fr、pt、it、de、nl、pl、sv、ru、tr、id、vi、ar、hi、th、ja、ko、zh-Hans 或 zh-Hant
  -h, --help        显示此帮助
  -v, --version     显示它将安装的 Orqevio 版本

你需要一个 Cloudflare 账户（免费套餐就够用）。首次运行时会打开浏览器，
供你登录。`,
  // n, no, 否, 不…, and the full-width ｎ that a Chinese input method may type.
  no: /^(n|ｎ|否|不|别|取消|算了)/i,
  yesNo: '[Y/n]',
  // Deleting backups needs a clear yes: the Chinese words only count on their own.
  yes: /^(y|ｙ|(是的?|要|删除?|好的?|对|确定|确认)[。！.!]?$)/i,
  noYes: '[y/N]',
  extraArgument: (arg) => `多余的参数“${arg}”。`,
  unknownOption: (option) => `未知选项“${option}”。`,
  missingValue: (option) => `选项“${option}”需要一个值。`,
  unknownCommand: (command) => `未知命令“${command}”。`,
  dryRunOnlyForDeployRepo: '--dry-run 只能与 deploy-repo 一起使用。',
  unknownLanguage: (language, available) => `未知语言“${language}”。请使用以下之一：${available}。`,
  needsNode: (minimum, current) => `需要 Node ${minimum} 或更高版本（你当前是 ${current}）。请到 https://nodejs.org 下载。`,
  askName: (defaultName) => `实例名称（${defaultName}）：`,
  badName: (name) => `“${name}”不能用作名称。`,
  nameRule: '请使用 1 到 50 个小写字母、数字或连字符（开头和结尾不能是连字符）。',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: `正在安装实例“${name}”`, update: `正在更新实例“${name}”`, recover: `正在恢复实例“${name}”的访问权限`, uninstall: `正在卸载实例“${name}”` }[action]}`,
  accountUnreachable: '无法检查你的 Cloudflare 账户。请几分钟后重试。',
  askUpdate: (name) => `你已经有一个名为“${name}”的实例。要把它更新到此版本吗？数据会保留。`,
  nothingChanged: '未做任何更改。如需另一个实例，请换一个名称：npx create-orqevio --name <名称>',
  copyNotFound: (name, installCommand) => `此账户中没有名为“${name}”的实例。要安装它，请运行：${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      '你的 Cloudflare 账户尚未启用 R2，而你的实例需要用它存储附件。',
      `请在控制台的 R2 → Overview 中启用：${dashboardUrl}`,
      '包含的用量是免费的（每月 10 GB 存储空间），不过 Cloudflare 可能会要求你添加付款方式。',
      `然后重新运行：${retryCommand}`,
    ].join('\n'),
  signInPrompt: '请在即将打开的浏览器中登录 Cloudflare。如果浏览器没有打开，请自行打开下面的链接…\n',
  signInFailed: (command) => `Cloudflare 登录未完成。如果浏览器没有打开，请单独运行 ${command} 登录，打开它显示的链接，然后重新运行本命令。`,
  noAccessToAccount: (account, accounts) => `当前会话无权访问账户“${account}”。可用账户：\n${accounts}`,
  noAccounts: '你的 Cloudflare 会话没有可用的账户。',
  chooseAccountWithFlag: (accounts) => `你有多个 Cloudflare 账户。请用 --account <id> 指定一个：\n${accounts}`,
  severalAccounts: (accounts) => `你有多个 Cloudflare 账户：\n${accounts}`,
  whichAccount: (count) => `要使用哪一个？（1-${count}）：`,
  deployFailed: '\n部署失败。请查看上面 Wrangler 的消息；你可以重新运行本命令，不会丢失任何内容。',
  workerAddress: (name) => `你的 Worker“${name}”的地址（Cloudflare 控制台 → Workers & Pages）`,
  updated: (version, address) => `\n你的实例已更新到 Orqevio ${version}：${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      '你的 Orqevio 实例已经启动运行。',
      '',
      `  地址      ${address}`,
      `  设置码    ${setupCode}`,
      '',
      '打开该地址，输入设置码和你的名字。随后 Orqevio 会给你访问密钥：',
      '请把它保存到密码管理器中，登录只需要它。',
      '一旦你认领了实例，设置码立即失效。',
      '',
      '以后：',
      `  ${updateCommand}    更新实例（数据会保留）`,
      `  ${recoverCommand}   丢失密钥时获取新的设置码`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `无法读取此文件夹中的 wrangler.jsonc：${detail}`,
  badRepoName: (name) => `wrangler.jsonc 中的 Worker 名称（“${name}”）无法使用。`,
  settingSetupCode: '正在把新的设置码保存到你的实例…',
  setupCodeFailed: '\n无法更改设置码。请查看上面 Wrangler 的消息。',
  recovered: (setupCode) =>
    [
      '',
      `新的设置码：${setupCode}`,
      '',
      '打开你的实例，选择“密钥丢了？”，输入此设置码即可获得新的访问密钥。',
      '所有会话都会退出登录；你的数据和保险库不会改变。',
      '如果别人可能拿到过密钥，请选择“别人可能拿到了它”，同时断开所有智能体的连接。',
    ].join('\n'),
  uninstallNeedsTerminal: '卸载时需要输入实例名称来确认：请在终端中运行本命令。',
  nothingToUninstall: (name) => `此账户中没有名为“${name}”的实例，因此没有可删除的内容。`,
  uninstallWarning: (name, bucket) =>
    [
      `这将永久删除实例“${name}”及其中的全部内容：`,
      '  · 它的 Worker，包括你的工作区、文档、保险库和智能体；',
      `  · 它的存储桶“${bucket}”，包括附件。`,
      '此操作无法撤销。如需保留保险库，请先从保险库做一次加密导出。',
      '',
    ].join('\n'),
  askUninstallName: (name) => `输入“${name}”以确认：`,
  nothingDeleted: '未删除任何内容。',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `存储桶“${bucket}”中仍有附件，而 Cloudflare 只能删除空的存储桶。未删除任何内容。`,
      `请用以下两种方式之一清空它，然后重新运行 ${retryCommand}：`,
      '  · 在你的实例中：设置 → 卸载 Orqevio（同时删除其余数据）；',
      `  · 在 Cloudflare 控制台中：R2 → ${bucket} → Settings → Empty Bucket。`,
    ].join('\n'),
  uninstallFailed: '\n卸载未完成。请查看上面 Wrangler 的消息；你可以重新运行本命令。',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `实例“${name}”已卸载：它的 Worker 和存储桶已从你的 Cloudflare 账户中移除。`,
      `如果你不用 Wrangler 做其他事情，请运行 ${logoutCommand} 退出登录。`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `存储桶“${bucket}”中仍有附件，而 Cloudflare 只能删除空的存储桶。`,
      '安装程序可以让你的实例删除它们：通过你的 Cloudflare 账户为实例授权，无需你的访问密钥。',
      '如果想用其他方式处理，请留空直接回车。',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `存储桶“${bucket}”保留着最近 7 个每日备份、最近 7 个手动备份，以及上次恢复前创建的备份；保留该存储桶，用相同名称重新安装的实例就能恢复这些备份。要把备份也删除吗？`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `存储桶“${bucket}”中仍有备份，而 Cloudflare 只能删除空的存储桶。`,
      '安装程序可以让你的实例删除它们：通过你的 Cloudflare 账户为实例授权，无需你的访问密钥。',
      '如果想用其他方式处理，请留空直接回车。',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `存储桶“${bucket}”中仍有备份，而 Cloudflare 只能删除空的存储桶。未删除任何内容。`,
      `请在 Cloudflare 控制台中清空它（R2 → ${bucket} → Settings → Empty Bucket），然后重新运行 ${retryCommand}。`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `它的备份保留在存储桶“${bucket}”中。要找回这些备份，请用相同名称安装一个实例（${installCommand}），然后在“设置 → 备份”中恢复其中一个。`,
      `要删除它们，请在 Cloudflare 控制台中清空并删除该存储桶：R2 → ${bucket}。`,
    ].join('\n'),
  askAddress: (name) => `你的实例地址（例如 https://${name}.<你的子域名>.workers.dev）：`,
  badAddress: (address) => `“${address}”不是一个网址：请使用你在浏览器中打开的那个地址。`,
  notOrqevio: (origin) => `${origin} 上没有 Orqevio 实例响应。`,
  otherCopy: (origin, other, name) => `${origin} 是实例“${other}”，而不是“${name}”。`,
  copyUnreachable: (origin, detail) => `无法连接到 ${origin} 上的实例（${detail}）。未删除任何内容。`,
  authorizingCopy: '正在通过你的 Cloudflare 账户为实例授权，并等待它响应（需要几秒钟）…',
  waitingForCopy: (minutes) => `你的实例还没有收到授权：Cloudflare 有时需要几分钟。继续等待中（最长 ${minutes} 分钟）；目前尚未删除任何内容。`,
  notThisAccount: (origin, name) => `${origin} 不是此 Cloudflare 账户中的实例“${name}”：它没有收到授权。未删除任何内容。`,
  copyTooOld: (updateCommand) => `你的实例版本较旧，无法执行此操作。请用 ${updateCommand} 更新后重新运行本命令，或在应用或控制台中清空存储桶。`,
  copyEmptied: '你的实例已删除其数据和附件。',
}
