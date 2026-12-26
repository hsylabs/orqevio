import type { Messages } from './types'

export const vi: Messages = {
  help: (defaultName) => `Cài đặt bản Orqevio của riêng bạn vào tài khoản Cloudflare của bạn.

Cách dùng:
  npx create-orqevio                   Cài một bản mới
  npx create-orqevio@latest update     Cập nhật bản của bạn lên phiên bản mới nhất (giữ nguyên dữ liệu)
  npx create-orqevio@latest recover    Lấy mã mới để khôi phục quyền truy cập
  npx create-orqevio@latest uninstall  Xóa bản của bạn và mọi thứ trong đó

Tùy chọn:
  --name <tên>      Tên của bản Orqevio (mặc định là ${defaultName}). Tên này là một phần địa chỉ của nó.
  --account <id>    Tài khoản Cloudflare sẽ dùng, nếu bạn có nhiều (hoặc CLOUDFLARE_ACCOUNT_ID)
  --lang <mã>       Ngôn ngữ của các thông báo này: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans hoặc zh-Hant
  -h, --help        Hiện trợ giúp này
  -v, --version     Hiện phiên bản Orqevio sẽ được cài

Bạn cần một tài khoản Cloudflare (gói miễn phí là đủ). Lần đầu tiên, trình duyệt
sẽ mở ra để bạn đăng nhập.`,
  // Không, ko, k, khong, thôi, đừng, chưa, hủy… and English «no». «nh…» is left out: «nhất trí» means yes.
  no: /^(n(?!h)|k|hông|hong|hổng|thôi|thoi|đừng|dừng|chưa|chua|hủy|huỷ|huy(?![a-z])|cancel)/i,
  yesNo: '[C/k]',
  // Only a whole, clear yes: «c», «có», «vâng», «đồng ý», «xóa», each with an optional particle.
  yes: /^(c|có|co\u0301|co|y|yes|vâng|đồng ý|xóa|xoá)(\s+(ạ|xóa|xoá|luôn|đi))?[.!]*$/i,
  noYes: '[c/K]',
  extraArgument: (arg) => `Thừa đối số “${arg}”.`,
  unknownOption: (option) => `Không có tùy chọn “${option}”.`,
  missingValue: (option) => `“${option}” cần một giá trị.`,
  unknownCommand: (command) => `Không có lệnh “${command}”.`,
  dryRunOnlyForDeployRepo: '--dry-run chỉ dùng được với deploy-repo.',
  unknownLanguage: (language, available) => `Không có ngôn ngữ “${language}”. Hãy dùng một trong: ${available}.`,
  needsNode: (minimum, current) => `Bạn cần Node ${minimum} trở lên (hiện có ${current}). Tải tại https://nodejs.org.`,
  askName: (defaultName) => `Tên của bản Orqevio (${defaultName}): `,
  badName: (name) => `Không dùng được “${name}” làm tên.`,
  nameRule: 'Dùng từ 1 đến 50 chữ cái thường, chữ số hoặc dấu gạch nối (không đặt gạch nối ở đầu hay cuối).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'Đang cài đặt', update: 'Đang cập nhật', recover: 'Đang khôi phục quyền truy cập', uninstall: 'Đang gỡ cài đặt' }[action]} bản “${name}”`,
  accountUnreachable: 'Không kiểm tra được tài khoản Cloudflare của bạn. Hãy thử lại sau vài phút.',
  askUpdate: (name) => `Bạn đã có một bản tên “${name}”. Cập nhật bản đó lên phiên bản này? Dữ liệu của bạn được giữ nguyên.`,
  nothingChanged: 'Chưa thay đổi gì. Để tạo bản khác, hãy dùng tên khác: npx create-orqevio --name <tên>',
  copyNotFound: (name, installCommand) => `Không có bản nào tên “${name}” trong tài khoản này. Để cài đặt: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Tài khoản Cloudflare của bạn chưa bật R2, mà bản Orqevio cần R2 để lưu tệp đính kèm.',
      `Bật R2 trong bảng điều khiển, tại R2 → Overview: ${dashboardUrl}`,
      'Mức dùng đi kèm là miễn phí (10 GB lưu trữ mỗi tháng), dù Cloudflare có thể yêu cầu phương thức thanh toán.',
      `Sau đó chạy lại: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Đăng nhập Cloudflare trong trình duyệt sắp mở ra. Nếu trình duyệt không mở, hãy tự mở liên kết bên dưới…\n',
  signInFailed: (command) => `Chưa hoàn tất đăng nhập Cloudflare. Nếu trình duyệt không mở, hãy đăng nhập riêng bằng ${command}, mở liên kết mà lệnh đó hiển thị rồi chạy lại lệnh này.`,
  noAccessToAccount: (account, accounts) => `Phiên này không có quyền truy cập tài khoản “${account}”. Các tài khoản dùng được:\n${accounts}`,
  noAccounts: 'Phiên Cloudflare của bạn không có tài khoản nào dùng được.',
  chooseAccountWithFlag: (accounts) => `Bạn có nhiều tài khoản Cloudflare. Chọn một tài khoản bằng --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `Bạn có nhiều tài khoản Cloudflare:\n${accounts}`,
  whichAccount: (count) => `Dùng tài khoản nào? (1-${count}): `,
  deployFailed: '\nTriển khai thất bại. Xem thông báo của Wrangler ở trên; bạn có thể chạy lại lệnh mà không mất gì.',
  workerAddress: (name) => `địa chỉ của Worker “${name}” (bảng điều khiển Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nBản của bạn đã được cập nhật lên Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Bản Orqevio của bạn đã hoạt động.',
      '',
      `  Địa chỉ        ${address}`,
      `  Mã thiết lập   ${setupCode}`,
      '',
      'Mở địa chỉ đó, nhập mã và tên của bạn. Orqevio sẽ cấp cho bạn khóa truy cập:',
      'hãy lưu vào trình quản lý mật khẩu, vì chỉ cần khóa đó là đăng nhập được.',
      'Mã hết hiệu lực ngay khi bạn nhận bản này.',
      '',
      'Về sau:',
      `  ${updateCommand}    cập nhật bản của bạn (giữ nguyên dữ liệu)`,
      `  ${recoverCommand}   cấp mã mới nếu bạn mất khóa`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Không đọc được wrangler.jsonc trong thư mục này: ${detail}`,
  badRepoName: (name) => `Không dùng được tên Worker trong wrangler.jsonc (“${name}”).`,
  settingSetupCode: 'Đang lưu mã thiết lập mới vào bản Orqevio của bạn…',
  setupCodeFailed: '\nKhông đổi được mã. Xem thông báo của Wrangler ở trên.',
  recovered: (setupCode) =>
    [
      '',
      `Mã thiết lập mới: ${setupCode}`,
      '',
      'Mở bản Orqevio của bạn, chọn “Mất khóa?” và nhập mã này để nhận khóa truy cập mới.',
      'Mọi phiên sẽ bị đăng xuất; dữ liệu và kho bảo mật của bạn không thay đổi.',
      'Nếu có thể người khác đã có khóa, hãy chọn “Người khác có thể đã có khóa” để ngắt kết nối cả các agent.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Để gỡ cài đặt, bạn phải nhập tên của bản Orqevio để xác nhận: hãy chạy lệnh này trong terminal.',
  nothingToUninstall: (name) => `Không có bản nào tên “${name}” trong tài khoản này, nên không có gì để xóa.`,
  uninstallWarning: (name, bucket) =>
    [
      `Thao tác này xóa vĩnh viễn bản “${name}”, cùng mọi thứ trong đó:`,
      '  · Worker của nó, cùng các không gian làm việc, tài liệu, kho bảo mật và agent của bạn;',
      `  · bucket “${bucket}” của nó, cùng các tệp đính kèm.`,
      'Không thể hoàn tác. Để giữ lại kho bảo mật, hãy xuất bản mã hóa từ kho trước.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Nhập “${name}” để xác nhận: `,
  nothingDeleted: 'Chưa xóa gì cả.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `Bucket “${bucket}” vẫn còn tệp đính kèm, mà Cloudflare chỉ xóa bucket trống. Chưa xóa gì cả.`,
      `Làm trống bucket theo một trong hai cách sau, rồi chạy lại ${retryCommand}:`,
      '  · trong bản Orqevio: Cài đặt → Gỡ cài đặt Orqevio, cách này cũng xóa phần dữ liệu còn lại;',
      `  · trong bảng điều khiển Cloudflare: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nGỡ cài đặt chưa hoàn tất. Xem thông báo của Wrangler ở trên; bạn có thể chạy lại lệnh.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `Đã gỡ cài đặt bản “${name}”: Worker và bucket của nó không còn trong tài khoản Cloudflare của bạn.`,
      `Nếu không dùng Wrangler vào việc gì khác, hãy đăng xuất bằng ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `Bucket “${bucket}” vẫn còn tệp đính kèm, mà Cloudflare chỉ xóa bucket trống.`,
      'Trình cài đặt có thể nhờ bản Orqevio của bạn xóa chúng: trình cài đặt ủy quyền cho bản đó từ tài khoản Cloudflare của bạn, không cần khóa truy cập.',
      'Để trống câu trả lời nếu muốn làm cách khác.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `Bucket “${bucket}” giữ 7 bản sao lưu hằng ngày gần nhất, 7 bản gần nhất do bạn tạo và bản tạo trước lần khôi phục gần nhất; nếu giữ lại, một bản Orqevio bạn cài lại với cùng tên có thể khôi phục chúng. Xóa luôn các bản sao lưu?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `Bucket “${bucket}” vẫn còn bản sao lưu, mà Cloudflare chỉ xóa bucket trống.`,
      'Trình cài đặt có thể nhờ bản Orqevio của bạn xóa chúng: trình cài đặt ủy quyền cho bản đó từ tài khoản Cloudflare của bạn, không cần khóa truy cập.',
      'Để trống câu trả lời nếu muốn làm cách khác.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `Bucket “${bucket}” vẫn còn bản sao lưu, mà Cloudflare chỉ xóa bucket trống. Chưa xóa gì cả.`,
      `Hãy làm trống bucket trong bảng điều khiển Cloudflare (R2 → ${bucket} → Settings → Empty Bucket), rồi chạy lại ${retryCommand}.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Các bản sao lưu vẫn nằm trong bucket “${bucket}”. Để lấy lại, hãy cài một bản cùng tên (${installCommand}) và khôi phục một bản sao lưu trong Cài đặt → Bản sao lưu.`,
      `Để xóa chúng, hãy làm trống và xóa bucket đó trong bảng điều khiển Cloudflare: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Địa chỉ bản Orqevio của bạn (ví dụ https://${name}.<tên-miền-phụ-của-bạn>.workers.dev): `,
  badAddress: (address) => `“${address}” không phải là địa chỉ: hãy dùng địa chỉ bạn mở trên trình duyệt.`,
  notOrqevio: (origin) => `Không có bản Orqevio nào phản hồi tại ${origin}.`,
  otherCopy: (origin, other, name) => `${origin} là bản “${other}”, không phải “${name}”.`,
  copyUnreachable: (origin, detail) => `Không kết nối được đến bản Orqevio của bạn tại ${origin} (${detail}). Chưa xóa gì cả.`,
  authorizingCopy: 'Đang ủy quyền cho bản Orqevio từ tài khoản Cloudflare của bạn và đợi bản đó phản hồi (vài giây)…',
  waitingForCopy: (minutes) => `Bản Orqevio của bạn chưa nhận được ủy quyền: đôi khi Cloudflare mất vài phút. Vẫn đang đợi (tối đa ${minutes} phút); hiện chưa xóa gì cả.`,
  notThisAccount: (origin, name) => `${origin} không phải bản “${name}” của tài khoản Cloudflare này: nó không nhận được ủy quyền. Chưa xóa gì cả.`,
  copyTooOld: (updateCommand) => `Bản Orqevio của bạn thuộc phiên bản cũ nên không làm được việc này. Hãy cập nhật bằng ${updateCommand} rồi chạy lại lệnh này, hoặc làm trống bucket từ ứng dụng hay bảng điều khiển.`,
  copyEmptied: 'Bản Orqevio của bạn đã xóa dữ liệu và tệp đính kèm của nó.',
}
