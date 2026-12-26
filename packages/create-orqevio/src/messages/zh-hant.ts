import type { Messages } from './types'

// Chinese characters take two columns in a terminal: labels are padded so the values line up.
export const zhHant: Messages = {
  help: (defaultName) => `把你自己的 Orqevio 站台安裝到你的 Cloudflare 帳號。

用法：
  npx create-orqevio                   安裝新的站台
  npx create-orqevio@latest update     將站台更新到最新版本（資料會保留）
  npx create-orqevio@latest recover    取得新的設定碼，復原你的存取權
  npx create-orqevio@latest uninstall  刪除你的站台和其中的所有內容

選項：
  --name <名稱>     站台名稱（預設為 ${defaultName}）。會成為網址的一部分。
  --account <id>    要使用的 Cloudflare 帳號（有多個帳號時；也可用 CLOUDFLARE_ACCOUNT_ID）
  --lang <代碼>     這些訊息使用的語言：en、es、fr、pt、it、de、nl、pl、sv、ru、tr、id、vi、ar、hi、th、ja、ko、zh-Hans 或 zh-Hant
  -h, --help        顯示這份說明
  -v, --version     顯示會安裝的 Orqevio 版本

你需要一個 Cloudflare 帳號（免費方案就夠用）。第一次執行時，會開啟瀏覽器
讓你登入。`,
  // n, no, 否, 不, 不要, 不用, and the full-width ｎ that a Chinese input method may type.
  no: /^(n|ｎ|否|不|別|取消)/i,
  yesNo: '[Y/n]',
  // Only whole Chinese answers: 「要保留」 must not delete the backups.
  yes: /^(y|ｙ|(是的?|要|刪除?|好的?|對|可以|確定|確認)[。！.!]?$)/i,
  noYes: '[y/N]',
  extraArgument: (arg) => `多了無法辨識的引數「${arg}」。`,
  unknownOption: (option) => `不明的選項「${option}」。`,
  missingValue: (option) => `選項「${option}」需要一個值。`,
  unknownCommand: (command) => `不明的指令「${command}」。`,
  dryRunOnlyForDeployRepo: '--dry-run 只能搭配 deploy-repo 使用。',
  unknownLanguage: (language, available) => `不支援的語言「${language}」。請使用下列其中一個：${available}。`,
  needsNode: (minimum, current) => `需要 Node ${minimum} 以上版本（你目前是 ${current}）。請到 https://nodejs.org 下載。`,
  askName: (defaultName) => `站台名稱（${defaultName}）：`,
  badName: (name) => `「${name}」不能當作名稱。`,
  nameRule: '請使用 1 到 50 個小寫英文字母、數字或連字號（開頭和結尾不可以是連字號）。',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: `正在安裝站台「${name}」`, update: `正在更新站台「${name}」`, recover: `正在復原站台「${name}」的存取權`, uninstall: `正在解除安裝站台「${name}」` }[action]}`,
  accountUnreachable: '無法檢查你的 Cloudflare 帳號。請幾分鐘後再試一次。',
  askUpdate: (name) => `你已經有一個名為「${name}」的站台。要更新到這個版本嗎？資料會保留。`,
  nothingChanged: '沒有做任何變更。如果要另外安裝一個站台，請使用其他名稱：npx create-orqevio --name <名稱>',
  copyNotFound: (name, installCommand) => `這個帳號中沒有名為「${name}」的站台。安裝方式：${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      '你的 Cloudflare 帳號還沒啟用 R2，而你的站台需要用它儲存附件。',
      `請在儀表板的 R2 → Overview 啟用：${dashboardUrl}`,
      '內含的用量免費（每月 10 GB 儲存空間），不過 Cloudflare 可能會要求提供付款方式。',
      `啟用後請再執行一次：${retryCommand}`,
    ].join('\n'),
  signInPrompt: '請在即將開啟的瀏覽器中登入 Cloudflare。如果瀏覽器沒有開啟，請自行開啟下方的連結…\n',
  signInFailed: (command) => `Cloudflare 登入沒有完成。如果瀏覽器沒有開啟，請先用 ${command} 單獨登入，開啟它顯示的連結，再重新執行這個指令。`,
  noAccessToAccount: (account, accounts) => `這個工作階段無權存取帳號「${account}」。可用的帳號：\n${accounts}`,
  noAccounts: '你的 Cloudflare 工作階段沒有可用的帳號。',
  chooseAccountWithFlag: (accounts) => `你有多個 Cloudflare 帳號。請用 --account <id> 指定其中一個：\n${accounts}`,
  severalAccounts: (accounts) => `你有多個 Cloudflare 帳號：\n${accounts}`,
  whichAccount: (count) => `要使用哪一個？（1-${count}）：`,
  deployFailed: '\n部署失敗。請查看上方 Wrangler 的訊息；重新執行指令不會遺失任何東西。',
  workerAddress: (name) => `你的 Worker「${name}」的網址（Cloudflare 儀表板 → Workers & Pages）`,
  updated: (version, address) => `\n你的站台已更新到 Orqevio ${version}：${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      '你的 Orqevio 站台已經上線運作。',
      '',
      `  網址         ${address}`,
      `  設定碼       ${setupCode}`,
      '',
      '開啟網址，輸入設定碼和你的名字。接著 Orqevio 會給你存取金鑰：',
      '請存進密碼管理工具，因為登入只需要它。',
      '認領站台後，設定碼就會立即失效。',
      '',
      '之後：',
      `  ${updateCommand}    更新你的站台（資料會保留）`,
      `  ${recoverCommand}   遺失金鑰時，給你新的設定碼`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `無法讀取這個資料夾中的 wrangler.jsonc：${detail}`,
  badRepoName: (name) => `wrangler.jsonc 中的 Worker 名稱（「${name}」）無法使用。`,
  settingSetupCode: '正在將新的設定碼儲存到你的站台…',
  setupCodeFailed: '\n無法變更設定碼。請查看上方 Wrangler 的訊息。',
  recovered: (setupCode) =>
    [
      '',
      `新的設定碼：${setupCode}`,
      '',
      '開啟你的站台，選擇「遺失金鑰了嗎？」，輸入這組設定碼即可取得新的存取金鑰。',
      '所有工作階段都會登出；你的資料和保險庫不會變動。',
      '如果金鑰可能被其他人拿到過，請選「可能有其他人拿到了」，一併中斷代理程式的連線。',
    ].join('\n'),
  uninstallNeedsTerminal: '解除安裝時需要輸入站台名稱來確認：請在終端機中執行這個指令。',
  nothingToUninstall: (name) => `這個帳號中沒有名為「${name}」的站台，沒有可刪除的內容。`,
  uninstallWarning: (name, bucket) =>
    [
      `這會永久刪除站台「${name}」和其中的所有內容：`,
      '  · 它的 Worker，包含你的工作區、文件、保險庫和代理程式；',
      `  · 它的儲存貯體「${bucket}」，包含附件。`,
      '此操作無法復原。若要保留保險庫，請先從保險庫匯出加密檔案。',
      '',
    ].join('\n'),
  askUninstallName: (name) => `輸入「${name}」以確認：`,
  nothingDeleted: '沒有刪除任何內容。',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `儲存貯體「${bucket}」裡還有附件，而 Cloudflare 只能刪除空的儲存貯體。沒有刪除任何內容。`,
      `請用下列任一方式清空，再重新執行 ${retryCommand}：`,
      '  · 在你的站台中：設定 → 解除安裝 Orqevio（也會刪除其餘資料）；',
      `  · 在 Cloudflare 儀表板中：R2 → ${bucket} → Settings → Empty Bucket。`,
    ].join('\n'),
  uninstallFailed: '\n解除安裝沒有完成。請查看上方 Wrangler 的訊息；你可以重新執行指令。',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `站台「${name}」已解除安裝：它的 Worker 和儲存貯體已從你的 Cloudflare 帳號移除。`,
      `如果你沒有其他地方要用 Wrangler，可以用 ${logoutCommand} 登出。`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `儲存貯體「${bucket}」裡還有附件，而 Cloudflare 只能刪除空的儲存貯體。`,
      '安裝程式可以讓你的站台刪除它們：由你的 Cloudflare 帳號授權站台執行，不需要你的存取金鑰。',
      '若要改用其他方式，請留空不填。',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `儲存貯體「${bucket}」保存了最近 7 份每日備份、最近 7 份手動備份，以及上次還原前建立的那一份；保留它的話，以相同名稱重新安裝的站台可以還原這些備份。要連備份一起刪除嗎？`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `儲存貯體「${bucket}」裡還有備份，而 Cloudflare 只能刪除空的儲存貯體。`,
      '安裝程式可以讓你的站台刪除它們：由你的 Cloudflare 帳號授權站台執行，不需要你的存取金鑰。',
      '若要改用其他方式，請留空不填。',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `儲存貯體「${bucket}」裡還有備份，而 Cloudflare 只能刪除空的儲存貯體。沒有刪除任何內容。`,
      `請在 Cloudflare 儀表板中清空它（R2 → ${bucket} → Settings → Empty Bucket），再重新執行 ${retryCommand}。`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `它的備份仍保留在儲存貯體「${bucket}」中。若要取回，請用相同名稱安裝站台（${installCommand}），再到「設定 → 備份」還原其中一份。`,
      `若要刪除備份，請在 Cloudflare 儀表板中清空並刪除該儲存貯體：R2 → ${bucket}。`,
    ].join('\n'),
  askAddress: (name) => `你的站台網址（例如 https://${name}.<你的子網域>.workers.dev）：`,
  badAddress: (address) => `「${address}」不是網址：請使用你在瀏覽器中開啟的那個網址。`,
  notOrqevio: (origin) => `${origin} 上沒有 Orqevio 站台回應。`,
  otherCopy: (origin, other, name) => `${origin} 是站台「${other}」，不是「${name}」。`,
  copyUnreachable: (origin, detail) => `無法連上你位於 ${origin} 的站台（${detail}）。沒有刪除任何內容。`,
  authorizingCopy: '正在透過你的 Cloudflare 帳號授權站台，並等待它回應（需要幾秒鐘）…',
  waitingForCopy: (minutes) => `你的站台還沒收到授權：Cloudflare 有時需要幾分鐘。繼續等待中（最多 ${minutes} 分鐘）；目前還沒有刪除任何內容。`,
  notThisAccount: (origin, name) => `${origin} 不是這個 Cloudflare 帳號的站台「${name}」：它沒有收到授權。沒有刪除任何內容。`,
  copyTooOld: (updateCommand) => `你的站台是較舊的版本，無法執行這項操作。請用 ${updateCommand} 更新後重新執行這個指令，或在應用程式或儀表板中清空儲存貯體。`,
  copyEmptied: '你的站台已刪除它的資料和附件。',
}
