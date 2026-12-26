import type { Messages } from './types'

// Korean characters take two columns in a terminal: labels are padded so the values line up.
// No particle follows an inserted value where its form would depend on how the value ends.
export const ko: Messages = {
  help: (defaultName) => `내 Cloudflare 계정에 나만의 Orqevio 인스턴스를 설치해요.

사용법:
  npx create-orqevio                   새 인스턴스 설치
  npx create-orqevio@latest update     인스턴스를 최신 버전으로 업데이트(데이터는 유지)
  npx create-orqevio@latest recover    액세스를 복구할 새 코드 발급
  npx create-orqevio@latest uninstall  인스턴스와 그 안의 모든 것 삭제

옵션:
  --name <이름>     인스턴스 이름(기본값: ${defaultName}). 주소의 일부가 돼요.
  --account <id>    사용할 Cloudflare 계정(여러 개인 경우, CLOUDFLARE_ACCOUNT_ID로도 지정 가능)
  --lang <코드>     메시지 언어: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans, zh-Hant 중 하나
  -h, --help        이 도움말 표시
  -v, --version     설치되는 Orqevio 버전 표시

Cloudflare 계정이 필요해요(무료 요금제로 충분해요). 처음에는 로그인할 수 있게
브라우저가 열려요.`,
  // n, 아니(요), ㄴ, and «ㅜ»: the n key while typing in Korean.
  no: /^(n|ㅜ|ㄴ|아니)/i,
  yesNo: '[Y/n]',
  // y, 예, 네, 응, ㅇ, and «ㅛ»: the y key while typing in Korean.
  yes: /^(y|yes|ㅛ|ㅇ+|예|네|넵|넹|응+)[.!~]?$/i,
  noYes: '[y/N]',
  extraArgument: (arg) => `예상하지 못한 인수예요: ‘${arg}’`,
  unknownOption: (option) => `알 수 없는 옵션이에요: ‘${option}’`,
  missingValue: (option) => `‘${option}’ 옵션에는 값이 필요해요.`,
  unknownCommand: (command) => `알 수 없는 명령이에요: ‘${command}’`,
  dryRunOnlyForDeployRepo: '--dry-run은 deploy-repo에서만 사용할 수 있어요.',
  unknownLanguage: (language, available) => `알 수 없는 언어예요: ‘${language}’. 다음 중에서 선택하세요: ${available}.`,
  needsNode: (minimum, current) => `Node ${minimum} 이상이 필요해요(현재 버전: ${current}). 다운로드: https://nodejs.org`,
  askName: (defaultName) => `인스턴스 이름(${defaultName}): `,
  badName: (name) => `‘${name}’ 이름은 사용할 수 없어요.`,
  nameRule: '영문 소문자, 숫자, 하이픈으로 1~50자를 입력하세요(하이픈은 맨 앞이나 맨 뒤에 쓸 수 없어요).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ‘${name}’ 인스턴스 ${{ install: '설치 중', update: '업데이트 중', recover: '액세스 복구 중', uninstall: '제거 중' }[action]}`,
  accountUnreachable: 'Cloudflare 계정을 확인하지 못했어요. 몇 분 후에 다시 시도하세요.',
  askUpdate: (name) => `‘${name}’ 인스턴스가 이미 있어요. 이 버전으로 업데이트할까요? 데이터는 유지돼요.`,
  nothingChanged: '아무것도 바꾸지 않았어요. 인스턴스를 하나 더 만들려면 다른 이름을 지정하세요: npx create-orqevio --name <이름>',
  copyNotFound: (name, installCommand) => `이 계정에는 ‘${name}’ 인스턴스가 없어요. 설치하려면: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Cloudflare 계정에 아직 R2가 사용 설정되어 있지 않아요. 인스턴스가 첨부 파일을 저장하려면 R2가 필요해요.',
      `대시보드의 R2 → Overview에서 사용 설정하세요: ${dashboardUrl}`,
      '포함된 사용량(월 10GB 저장)은 무료지만, Cloudflare에서 결제 수단을 요청할 수 있어요.',
      `그런 다음 다시 실행하세요: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: '곧 열리는 브라우저에서 Cloudflare에 로그인하세요. 열리지 않으면 아래 링크를 직접 여세요…\n',
  signInFailed: (command) => `Cloudflare 로그인이 완료되지 않았어요. 브라우저가 열리지 않았다면 ${command} 명령으로 따로 로그인한 다음, 표시되는 링크를 열고 이 명령을 다시 실행하세요.`,
  noAccessToAccount: (account, accounts) => `이 세션에는 ‘${account}’ 계정에 액세스할 권한이 없어요. 사용할 수 있는 계정:\n${accounts}`,
  noAccounts: 'Cloudflare 세션에 사용할 수 있는 계정이 없어요.',
  chooseAccountWithFlag: (accounts) => `Cloudflare 계정이 여러 개예요. --account <id>로 하나를 선택하세요:\n${accounts}`,
  severalAccounts: (accounts) => `Cloudflare 계정이 여러 개예요:\n${accounts}`,
  whichAccount: (count) => `어느 계정을 사용할까요? (1-${count}): `,
  deployFailed: '\n배포에 실패했어요. 위의 Wrangler 메시지를 확인하세요. 잃는 것은 없으니 명령을 다시 실행해도 돼요.',
  workerAddress: (name) => `Worker ‘${name}’의 주소(Cloudflare 대시보드 → Workers & Pages)`,
  updated: (version, address) => `\n인스턴스를 Orqevio ${version} 버전으로 업데이트했어요: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Orqevio 인스턴스가 준비되어 실행 중이에요.',
      '',
      `  주소            ${address}`,
      `  초기 설정 코드  ${setupCode}`,
      '',
      '주소를 열고 코드와 이름을 입력하세요. 그러면 Orqevio가 액세스 키를 알려 줘요.',
      '로그인에 필요한 건 이 키뿐이니 비밀번호 관리자에 저장하세요.',
      '인스턴스를 등록하면 코드는 바로 만료돼요.',
      '',
      '나중에:',
      `  ${updateCommand}    인스턴스를 업데이트해요(데이터는 유지)`,
      `  ${recoverCommand}   키를 잃어버렸을 때 새 코드를 발급해요`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `이 폴더의 wrangler.jsonc 파일을 읽을 수 없어요: ${detail}`,
  badRepoName: (name) => `wrangler.jsonc에 있는 Worker 이름(‘${name}’)은 사용할 수 없어요.`,
  settingSetupCode: '인스턴스에 새 초기 설정 코드를 저장하는 중…',
  setupCodeFailed: '\n코드를 바꾸지 못했어요. 위의 Wrangler 메시지를 확인하세요.',
  recovered: (setupCode) =>
    [
      '',
      `새 초기 설정 코드: ${setupCode}`,
      '',
      '인스턴스를 열고 ‘키를 잃어버렸나요?’를 선택한 다음, 이 코드를 입력하면 새 액세스 키를 받아요.',
      '모든 세션이 로그아웃되고, 데이터와 보관함은 바뀌지 않아요.',
      '다른 사람이 키를 갖고 있었을 수 있다면 ‘다른 사람이 갖고 있을 수 있어요’를 선택해 에이전트 연결도 해제하세요.',
    ].join('\n'),
  uninstallNeedsTerminal: '제거하려면 인스턴스 이름을 입력해 확인해야 해요. 터미널에서 이 명령을 실행하세요.',
  nothingToUninstall: (name) => `이 계정에는 ‘${name}’ 인스턴스가 없어서 삭제할 것이 없어요.`,
  uninstallWarning: (name, bucket) =>
    [
      `‘${name}’ 인스턴스와 그 안의 모든 것을 영구 삭제해요:`,
      '  · Worker(워크스페이스, 문서, 보관함, 에이전트 포함)',
      `  · ‘${bucket}’ 버킷(첨부 파일 포함)`,
      '되돌릴 수 없어요. 보관함을 남기려면 먼저 보관함을 암호화해서 내보내세요.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `확인하려면 다음 이름을 입력하세요(‘${name}’): `,
  nothingDeleted: '아무것도 삭제하지 않았어요.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `‘${bucket}’ 버킷에 아직 첨부 파일이 남아 있는데, Cloudflare는 빈 버킷만 삭제해요. 아무것도 삭제하지 않았어요.`,
      `다음 두 가지 방법 중 하나로 비운 뒤 ${retryCommand} 명령을 다시 실행하세요:`,
      '  · 인스턴스에서: 설정 → Orqevio 제거(나머지 데이터도 함께 삭제돼요)',
      `  · Cloudflare 대시보드에서: R2 → ${bucket} → Settings → Empty Bucket`,
    ].join('\n'),
  uninstallFailed: '\n제거를 끝내지 못했어요. 위의 Wrangler 메시지를 확인하세요. 명령을 다시 실행해도 돼요.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `‘${name}’ 인스턴스를 제거했어요. Worker와 버킷이 Cloudflare 계정에서 삭제됐어요.`,
      `다른 용도로 Wrangler를 쓰지 않는다면 ${logoutCommand} 명령으로 로그아웃하세요.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `‘${bucket}’ 버킷에 아직 첨부 파일이 남아 있는데, Cloudflare는 빈 버킷만 삭제해요.`,
      '설치 프로그램이 인스턴스에 파일 삭제를 맡길 수 있어요. 액세스 키 없이 Cloudflare 계정에서 인스턴스에 권한을 부여해요.',
      '다른 방법으로 하려면 답을 비워 두세요.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `‘${bucket}’ 버킷에는 최근 일일 백업 7개, 직접 만든 최근 백업 7개, 마지막 복원 전에 만든 백업 1개가 보관돼 있어요. 남겨 두면 같은 이름으로 다시 설치한 인스턴스에서 복원할 수 있어요. 백업도 삭제할까요?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `‘${bucket}’ 버킷에 아직 백업이 남아 있는데, Cloudflare는 빈 버킷만 삭제해요.`,
      '설치 프로그램이 인스턴스에 백업 삭제를 맡길 수 있어요. 액세스 키 없이 Cloudflare 계정에서 인스턴스에 권한을 부여해요.',
      '다른 방법으로 하려면 답을 비워 두세요.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `‘${bucket}’ 버킷에 아직 백업이 남아 있는데, Cloudflare는 빈 버킷만 삭제해요. 아무것도 삭제하지 않았어요.`,
      `Cloudflare 대시보드(R2 → ${bucket} → Settings → Empty Bucket)에서 비운 뒤 ${retryCommand} 명령을 다시 실행하세요.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `백업은 ‘${bucket}’ 버킷에 남아 있어요. 되살리려면 같은 이름으로 인스턴스를 설치한 뒤(${installCommand}), 설정 → 백업에서 복원하세요.`,
      `삭제하려면 Cloudflare 대시보드에서 해당 버킷을 비우고 삭제하세요: R2 → ${bucket}`,
    ].join('\n'),
  askAddress: (name) => `인스턴스 주소(예: https://${name}.<내-서브도메인>.workers.dev): `,
  badAddress: (address) => `‘${address}’ 값은 주소가 아니에요. 브라우저에서 여는 주소를 입력하세요.`,
  notOrqevio: (origin) => `${origin}에서 응답하는 Orqevio 인스턴스가 없어요.`,
  otherCopy: (origin, other, name) => `${origin}에 있는 것은 ‘${other}’ 인스턴스이며, ‘${name}’ 인스턴스가 아니에요.`,
  copyUnreachable: (origin, detail) => `${origin}의 인스턴스에 연결하지 못했어요(${detail}). 아무것도 삭제하지 않았어요.`,
  authorizingCopy: 'Cloudflare 계정에서 인스턴스에 권한을 부여하고 응답을 기다리는 중(몇 초 걸려요)…',
  waitingForCopy: (minutes) => `인스턴스에 아직 권한이 전달되지 않았어요. Cloudflare에서는 몇 분 걸릴 때도 있어요. 최대 ${minutes}분까지 계속 기다려요. 아직 아무것도 삭제하지 않았어요.`,
  notThisAccount: (origin, name) => `${origin}에 있는 것은 이 Cloudflare 계정의 ‘${name}’ 인스턴스가 아니에요. 권한이 전달되지 않았어요. 아무것도 삭제하지 않았어요.`,
  copyTooOld: (updateCommand) => `인스턴스가 이전 버전이라 이 작업을 할 수 없어요. ${updateCommand} 명령으로 업데이트한 뒤 이 명령을 다시 실행하거나, 앱 또는 대시보드에서 버킷을 비우세요.`,
  copyEmptied: '인스턴스가 데이터와 첨부 파일을 삭제했어요.',
}
