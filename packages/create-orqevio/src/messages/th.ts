import type { Messages } from './types'

export const th: Messages = {
  help: (defaultName) => `ติดตั้งอินสแตนซ์ Orqevio ของคุณเองในบัญชี Cloudflare ของคุณ

วิธีใช้:
  npx create-orqevio                   ติดตั้งอินสแตนซ์ใหม่
  npx create-orqevio@latest update     อัปเดตอินสแตนซ์เป็นเวอร์ชันล่าสุด (ข้อมูลยังอยู่ครบ)
  npx create-orqevio@latest recover    ขอรหัสใหม่เพื่อกู้คืนการเข้าถึง
  npx create-orqevio@latest uninstall  ลบอินสแตนซ์และทุกอย่างในนั้น

ตัวเลือก:
  --name <name>     ชื่ออินสแตนซ์ (ค่าเริ่มต้นคือ ${defaultName}) ชื่อนี้จะเป็นส่วนหนึ่งของที่อยู่
  --account <id>    บัญชี Cloudflare ที่จะใช้ หากมีหลายบัญชี (หรือ CLOUDFLARE_ACCOUNT_ID)
  --lang <code>     ภาษาของข้อความเหล่านี้: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans หรือ zh-Hant
  -h, --help        แสดงความช่วยเหลือนี้
  -v, --version     แสดงเวอร์ชันของ Orqevio ที่จะติดตั้ง

คุณต้องมีบัญชี Cloudflare (แพ็กเกจฟรีก็เพียงพอ) ในครั้งแรก เบราว์เซอร์จะเปิดขึ้น
เพื่อให้คุณเข้าสู่ระบบ`,
  // «ื» is the «n» key on a Thai keyboard.
  no: /^(n|ｎ|ื|ไม่|อย่า|ยกเลิก)/i,
  yesNo: '[Y/n]',
  // Deleting backups needs a whole, clear yes.
  yes: /^(y(es|eah|ep)?|ｙ|ใช่(แล้ว|เลย)?|ลบ(เลย|ได้เลย|ได้)?|ตกลง|ยืนยัน)\s*(ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ)?[.!]?$/i,
  noYes: '[y/N]',
  extraArgument: (arg) => `มีอาร์กิวเมนต์เกินมา: “${arg}”`,
  unknownOption: (option) => `ไม่รู้จักตัวเลือก “${option}”`,
  missingValue: (option) => `“${option}” ต้องมีค่า`,
  unknownCommand: (command) => `ไม่รู้จักคำสั่ง “${command}”`,
  dryRunOnlyForDeployRepo: '--dry-run ใช้ได้กับ deploy-repo เท่านั้น',
  unknownLanguage: (language, available) => `ไม่รู้จักภาษา “${language}” เลือกใช้หนึ่งในภาษาเหล่านี้: ${available}`,
  needsNode: (minimum, current) => `คุณต้องใช้ Node ${minimum} ขึ้นไป (เวอร์ชันที่มีคือ ${current}) ดาวน์โหลดได้ที่ https://nodejs.org`,
  askName: (defaultName) => `ชื่ออินสแตนซ์ (${defaultName}): `,
  badName: (name) => `ใช้ “${name}” เป็นชื่อไม่ได้`,
  nameRule: 'ใช้ตัวอักษรพิมพ์เล็ก ตัวเลข หรือขีดกลาง 1 ถึง 50 ตัว (ห้ามมีขีดกลางที่ต้นหรือท้ายชื่อ)',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'กำลังติดตั้ง', update: 'กำลังอัปเดต', recover: 'กำลังกู้คืนการเข้าถึง', uninstall: 'กำลังถอนการติดตั้ง' }[action]}อินสแตนซ์ “${name}”`,
  accountUnreachable: 'ตรวจสอบบัญชี Cloudflare ของคุณไม่ได้ ลองอีกครั้งในอีกสองสามนาที',
  askUpdate: (name) => `คุณมีอินสแตนซ์ชื่อ “${name}” อยู่แล้ว อัปเดตเป็นเวอร์ชันนี้ไหม ข้อมูลของคุณจะยังอยู่ครบ`,
  nothingChanged: 'ไม่มีอะไรเปลี่ยนแปลง หากต้องการอีกอินสแตนซ์หนึ่ง ให้ใช้ชื่ออื่น: npx create-orqevio --name <name>',
  copyNotFound: (name, installCommand) => `ไม่มีอินสแตนซ์ชื่อ “${name}” ในบัญชีนี้ ติดตั้งด้วย: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'บัญชี Cloudflare ของคุณยังไม่ได้เปิดใช้ R2 ซึ่งอินสแตนซ์ของคุณต้องใช้เก็บไฟล์แนบ',
      `เปิดใช้ในแดชบอร์ดที่ R2 → Overview: ${dashboardUrl}`,
      'ปริมาณการใช้งานที่รวมมาให้นั้นฟรี (พื้นที่เก็บข้อมูล 10 GB ต่อเดือน) แม้ Cloudflare อาจขอให้เพิ่มวิธีการชำระเงิน',
      `จากนั้นรันอีกครั้ง: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'เข้าสู่ระบบ Cloudflare ในเบราว์เซอร์ที่กำลังจะเปิด หากเบราว์เซอร์ไม่เปิด ให้เปิดลิงก์ด้านล่างด้วยตัวเอง…\n',
  signInFailed: (command) => `การเข้าสู่ระบบ Cloudflare ยังไม่เสร็จสมบูรณ์ หากเบราว์เซอร์ไม่เปิด ให้เข้าสู่ระบบแยกต่างหากด้วย ${command} เปิดลิงก์ที่แสดง แล้วรันคำสั่งนี้อีกครั้ง`,
  noAccessToAccount: (account, accounts) => `เซสชันนี้ไม่มีสิทธิ์เข้าถึงบัญชี “${account}” บัญชีที่ใช้ได้:\n${accounts}`,
  noAccounts: 'เซสชัน Cloudflare ของคุณไม่มีบัญชีที่ใช้ได้',
  chooseAccountWithFlag: (accounts) => `คุณมีบัญชี Cloudflare หลายบัญชี เลือกหนึ่งบัญชีด้วย --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `คุณมีบัญชี Cloudflare หลายบัญชี:\n${accounts}`,
  whichAccount: (count) => `จะใช้บัญชีใด (1-${count}): `,
  deployFailed: '\nดีพลอยไม่สำเร็จ ดูข้อความของ Wrangler ด้านบน คุณรันคำสั่งอีกครั้งได้โดยไม่มีอะไรหาย',
  workerAddress: (name) => `ที่อยู่ของ Worker “${name}” ของคุณ (แดชบอร์ด Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nอัปเดตอินสแตนซ์ของคุณเป็น Orqevio ${version} แล้ว: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'อินสแตนซ์ Orqevio ของคุณพร้อมใช้งานแล้ว',
      '',
      `  ที่อยู่           ${address}`,
      `  รหัสตั้งค่า       ${setupCode}`,
      '',
      'เปิดที่อยู่นี้ แล้วป้อนรหัสและชื่อของคุณ จากนั้น Orqevio จะให้คีย์การเข้าถึงแก่คุณ:',
      'บันทึกคีย์ไว้ในโปรแกรมจัดการรหัสผ่าน เพราะใช้คีย์นี้อย่างเดียวก็เข้าสู่ระบบได้',
      'รหัสตั้งค่าจะใช้ไม่ได้ทันทีที่คุณรับเป็นเจ้าของอินสแตนซ์',
      '',
      'ในภายหลัง:',
      `  ${updateCommand}    อัปเดตอินสแตนซ์ของคุณ (ข้อมูลยังอยู่ครบ)`,
      `  ${recoverCommand}   ขอรหัสใหม่หากคุณทำคีย์หาย`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `อ่าน wrangler.jsonc ในโฟลเดอร์นี้ไม่ได้: ${detail}`,
  badRepoName: (name) => `ใช้ชื่อ Worker ใน wrangler.jsonc (“${name}”) ไม่ได้`,
  settingSetupCode: 'กำลังบันทึกรหัสตั้งค่าใหม่ลงในอินสแตนซ์ของคุณ…',
  setupCodeFailed: '\nเปลี่ยนรหัสไม่ได้ ดูข้อความของ Wrangler ด้านบน',
  recovered: (setupCode) =>
    [
      '',
      `รหัสตั้งค่าใหม่: ${setupCode}`,
      '',
      'เปิดอินสแตนซ์ของคุณ เลือก “ทำคีย์หายใช่ไหม” แล้วป้อนรหัสนี้เพื่อรับคีย์การเข้าถึงใหม่',
      'ทุกเซสชันจะถูกออกจากระบบ ส่วนข้อมูลและตู้นิรภัยของคุณไม่เปลี่ยนแปลง',
      'หากคนอื่นอาจได้คีย์ไป ให้ตอบว่า “อาจมีคนอื่นได้คีย์ไป” เพื่อตัดการเชื่อมต่อเอเจนต์ของคุณด้วย',
    ].join('\n'),
  uninstallNeedsTerminal: 'การถอนการติดตั้งต้องพิมพ์ชื่ออินสแตนซ์เพื่อยืนยัน: ให้รันคำสั่งนี้ในเทอร์มินัล',
  nothingToUninstall: (name) => `ไม่มีอินสแตนซ์ชื่อ “${name}” ในบัญชีนี้ จึงไม่มีอะไรให้ลบ`,
  uninstallWarning: (name, bucket) =>
    [
      `การดำเนินการนี้จะลบอินสแตนซ์ “${name}” อย่างถาวร พร้อมทุกอย่างในนั้น:`,
      '  · Worker ของอินสแตนซ์ รวมถึงพื้นที่ทำงาน เอกสาร ตู้นิรภัย และเอเจนต์ของคุณ',
      `  · บักเก็ต “${bucket}” ของอินสแตนซ์ รวมถึงไฟล์แนบ`,
      'การดำเนินการนี้ย้อนกลับไม่ได้ หากต้องการเก็บตู้นิรภัยไว้ ให้ส่งออกไฟล์แบบเข้ารหัสจากตู้นิรภัยก่อน',
      '',
    ].join('\n'),
  askUninstallName: (name) => `พิมพ์ “${name}” เพื่อยืนยัน: `,
  nothingDeleted: 'ไม่มีอะไรถูกลบ',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `บักเก็ต “${bucket}” ยังมีไฟล์แนบอยู่ และ Cloudflare ลบได้เฉพาะบักเก็ตที่ว่างเปล่า จึงไม่มีอะไรถูกลบ`,
      `ล้างบักเก็ตด้วยวิธีใดวิธีหนึ่งต่อไปนี้ แล้วรัน ${retryCommand} อีกครั้ง:`,
      '  · ในอินสแตนซ์ของคุณ: การตั้งค่า → ถอนการติดตั้ง Orqevio ซึ่งจะลบข้อมูลที่เหลือของอินสแตนซ์ด้วย',
      `  · ในแดชบอร์ด Cloudflare: R2 → ${bucket} → Settings → Empty Bucket`,
    ].join('\n'),
  uninstallFailed: '\nการถอนการติดตั้งไม่เสร็จสมบูรณ์ ดูข้อความของ Wrangler ด้านบน คุณรันคำสั่งอีกครั้งได้',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `ถอนการติดตั้งอินสแตนซ์ “${name}” แล้ว: Worker และบักเก็ตถูกลบออกจากบัญชี Cloudflare ของคุณแล้ว`,
      `หากไม่ได้ใช้ Wrangler ทำอย่างอื่น ให้ออกจากระบบด้วย ${logoutCommand}`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `บักเก็ต “${bucket}” ยังมีไฟล์แนบอยู่ และ Cloudflare ลบได้เฉพาะบักเก็ตที่ว่างเปล่า`,
      'ตัวติดตั้งให้อินสแตนซ์ของคุณลบไฟล์เหล่านั้นได้ โดยให้สิทธิ์อินสแตนซ์จากบัญชี Cloudflare ของคุณ ไม่ต้องใช้คีย์การเข้าถึง',
      'หากต้องการทำด้วยวิธีอื่น ให้เว้นคำตอบว่างไว้',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `บักเก็ต “${bucket}” เก็บข้อมูลสำรองรายวัน 7 ชุดล่าสุด ชุดที่คุณสร้างเอง 7 ชุดล่าสุด และชุดที่สร้างก่อนการกู้คืนครั้งล่าสุด หากเก็บไว้ อินสแตนซ์ที่คุณติดตั้งใหม่ด้วยชื่อเดิมจะกู้คืนได้ ลบข้อมูลสำรองของอินสแตนซ์ด้วยไหม`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `บักเก็ต “${bucket}” ยังมีข้อมูลสำรองอยู่ และ Cloudflare ลบได้เฉพาะบักเก็ตที่ว่างเปล่า`,
      'ตัวติดตั้งให้อินสแตนซ์ของคุณลบข้อมูลสำรองเหล่านั้นได้ โดยให้สิทธิ์อินสแตนซ์จากบัญชี Cloudflare ของคุณ ไม่ต้องใช้คีย์การเข้าถึง',
      'หากต้องการทำด้วยวิธีอื่น ให้เว้นคำตอบว่างไว้',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `บักเก็ต “${bucket}” ยังมีข้อมูลสำรองอยู่ และ Cloudflare ลบได้เฉพาะบักเก็ตที่ว่างเปล่า จึงไม่มีอะไรถูกลบ`,
      `ล้างบักเก็ตในแดชบอร์ด Cloudflare (R2 → ${bucket} → Settings → Empty Bucket) แล้วรัน ${retryCommand} อีกครั้ง`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `ข้อมูลสำรองของอินสแตนซ์ยังอยู่ในบักเก็ต “${bucket}” หากต้องการนำกลับมา ให้ติดตั้งอินสแตนซ์ด้วยชื่อเดิม (${installCommand}) แล้วกู้คืนชุดใดชุดหนึ่งที่ การตั้งค่า → ข้อมูลสำรอง`,
      `หากต้องการลบ ให้ล้างและลบบักเก็ตนั้นในแดชบอร์ด Cloudflare: R2 → ${bucket}`,
    ].join('\n'),
  askAddress: (name) => `ที่อยู่อินสแตนซ์ของคุณ (เช่น https://${name}.<your-subdomain>.workers.dev): `,
  badAddress: (address) => `“${address}” ไม่ใช่ที่อยู่: ให้ใช้ที่อยู่ที่คุณเปิดในเบราว์เซอร์`,
  notOrqevio: (origin) => `ไม่มีอินสแตนซ์ Orqevio ตอบกลับที่ ${origin}`,
  otherCopy: (origin, other, name) => `${origin} คืออินสแตนซ์ “${other}” ไม่ใช่ “${name}”`,
  copyUnreachable: (origin, detail) => `เชื่อมต่ออินสแตนซ์ของคุณที่ ${origin} ไม่ได้ (${detail}) ไม่มีอะไรถูกลบ`,
  authorizingCopy: 'กำลังให้สิทธิ์อินสแตนซ์จากบัญชี Cloudflare ของคุณ และรอการตอบกลับ (ไม่กี่วินาที)…',
  waitingForCopy: (minutes) => `อินสแตนซ์ของคุณยังไม่ได้รับสิทธิ์: บางครั้ง Cloudflare ใช้เวลาหลายนาที กำลังรอต่อ (สูงสุด ${minutes} นาที) ยังไม่มีอะไรถูกลบ`,
  notThisAccount: (origin, name) => `${origin} ไม่ใช่อินสแตนซ์ “${name}” ของบัญชี Cloudflare นี้: ที่อยู่นี้ไม่ได้รับสิทธิ์ที่ให้ไป ไม่มีอะไรถูกลบ`,
  copyTooOld: (updateCommand) => `อินสแตนซ์ของคุณเป็นเวอร์ชันเก่าที่ยังทำสิ่งนี้ไม่ได้ อัปเดตด้วย ${updateCommand} แล้วรันคำสั่งนี้อีกครั้ง หรือล้างบักเก็ตจากแอปหรือแดชบอร์ด`,
  copyEmptied: 'อินสแตนซ์ของคุณลบข้อมูลและไฟล์แนบของตัวเองแล้ว',
}
