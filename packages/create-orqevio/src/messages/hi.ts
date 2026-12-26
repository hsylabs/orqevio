import type { Messages } from './types'

export const hi: Messages = {
  help: (defaultName) => `आपके Cloudflare खाते पर Orqevio का आपका अपना इंस्टेंस इंस्टॉल करता है।

इस्तेमाल:
  npx create-orqevio                   नया इंस्टेंस इंस्टॉल करें
  npx create-orqevio@latest update     अपने इंस्टेंस को नए वर्शन पर अपडेट करें (आपका डेटा बना रहता है)
  npx create-orqevio@latest recover    अपना एक्सेस वापस पाने के लिए नया कोड पाएँ
  npx create-orqevio@latest uninstall  अपना इंस्टेंस और उसमें मौजूद सब कुछ डिलीट करें

विकल्प:
  --name <name>     इंस्टेंस का नाम (डिफ़ॉल्ट रूप से ${defaultName})। यह उसके पते का हिस्सा बनता है।
  --account <id>    कई खाते हों, तो कौन-सा Cloudflare खाता इस्तेमाल करें (या CLOUDFLARE_ACCOUNT_ID)
  --lang <code>     इन संदेशों की भाषा: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans या zh-Hant
  -h, --help        यह मदद दिखाएँ
  -v, --version     Orqevio का वह वर्शन दिखाएँ जो यह इंस्टॉल करता है

आपको एक Cloudflare खाता चाहिए (मुफ़्त प्लान काफ़ी है)। पहली बार साइन इन करने के लिए
आपका ब्राउज़र खुलेगा।`,
  // «जी नहीं», «अभी नहीं» and their Latin spellings are a no too.
  no: /^(?:(?:जी|अभी|बिल्कुल|बिलकुल|ji|abhi|bilkul)[\s,]*)*(?:n|न|मत|रहने)/i,
  yesNo: '[Y/n]',
  // Only a whole yes: «हाँ», «जी हाँ», «y», «yes», «haan».
  yes: /^(?:y|yes|(?:(?:जी|ji)[\s,]*)?(?:हाँ|हां|haan))[\s.!।]*$/i,
  noYes: '[y/N]',
  extraArgument: (arg) => `“${arg}” यहाँ नहीं होना चाहिए।`,
  unknownOption: (option) => `अज्ञात विकल्प “${option}”।`,
  missingValue: (option) => `“${option}” के लिए एक वैल्यू चाहिए।`,
  unknownCommand: (command) => `अज्ञात कमांड “${command}”।`,
  dryRunOnlyForDeployRepo: '--dry-run सिर्फ़ deploy-repo के साथ काम करता है।',
  unknownLanguage: (language, available) => `अज्ञात भाषा “${language}”। इनमें से कोई एक इस्तेमाल करें: ${available}।`,
  needsNode: (minimum, current) => `आपको Node ${minimum} या उससे नया वर्शन चाहिए (आपके पास ${current} है)। इसे https://nodejs.org से डाउनलोड करें।`,
  askName: (defaultName) => `इंस्टेंस का नाम (${defaultName}): `,
  badName: (name) => `“${name}” को नाम के रूप में इस्तेमाल नहीं किया जा सकता।`,
  nameRule: '1 से 50 तक छोटे अक्षर, अंक या हाइफ़न इस्तेमाल करें (शुरू या आखिर में हाइफ़न नहीं)।',
  heading: (action, version, name) =>
    `Orqevio ${version} · इंस्टेंस “${name}” ${{ install: 'इंस्टॉल किया जा रहा है', update: 'अपडेट किया जा रहा है', recover: 'का एक्सेस वापस पाया जा रहा है', uninstall: 'अनइंस्टॉल किया जा रहा है' }[action]}`,
  accountUnreachable: 'आपका Cloudflare खाता जाँचा नहीं जा सका। कुछ मिनट बाद फिर कोशिश करें।',
  askUpdate: (name) => `आपके पास पहले से “${name}” नाम का एक इंस्टेंस है। क्या इसे इस वर्शन पर अपडेट करें? आपका डेटा बना रहेगा।`,
  nothingChanged: 'कुछ भी नहीं बदला। दूसरे इंस्टेंस के लिए कोई और नाम इस्तेमाल करें: npx create-orqevio --name <name>',
  copyNotFound: (name, installCommand) => `इस खाते में “${name}” नाम का कोई इंस्टेंस नहीं है। इसे इंस्टॉल करने के लिए: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'आपके Cloudflare खाते में अभी R2 चालू नहीं है, और अटैचमेंट रखने के लिए आपके इंस्टेंस को इसकी ज़रूरत है।',
      `इसे डैशबोर्ड में R2 → Overview पर चालू करें: ${dashboardUrl}`,
      'प्लान में शामिल इस्तेमाल मुफ़्त है (हर महीने 10 GB स्टोरेज), हालाँकि Cloudflare भुगतान का कोई तरीका माँग सकता है।',
      `फिर दोबारा चलाएँ: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'अब खुलने वाले ब्राउज़र में Cloudflare में साइन इन करें। अगर वह न खुले, तो नीचे दिया गया लिंक खुद खोलें…\n',
  signInFailed: (command) => `Cloudflare में साइन इन पूरा नहीं हुआ। अगर ब्राउज़र नहीं खुला, तो ${command} से अलग से साइन इन करें, उसमें दिखने वाला लिंक खोलें और यह कमांड दोबारा चलाएँ।`,
  noAccessToAccount: (account, accounts) => `इस सेशन के पास “${account}” खाते का एक्सेस नहीं है। उपलब्ध खाते:\n${accounts}`,
  noAccounts: 'आपके Cloudflare सेशन में कोई खाता उपलब्ध नहीं है।',
  chooseAccountWithFlag: (accounts) => `आपके कई Cloudflare खाते हैं। --account <id> से कोई एक चुनें:\n${accounts}`,
  severalAccounts: (accounts) => `आपके कई Cloudflare खाते हैं:\n${accounts}`,
  whichAccount: (count) => `कौन-सा खाता इस्तेमाल करें? (1-${count}): `,
  deployFailed: '\nडिप्लॉय नहीं हो सका। ऊपर Wrangler का संदेश देखें; आप बिना कुछ खोए यह कमांड दोबारा चला सकते हैं।',
  workerAddress: (name) => `आपके Worker “${name}” का पता (Cloudflare डैशबोर्ड → Workers & Pages)`,
  updated: (version, address) => `\nआपका इंस्टेंस Orqevio ${version} पर अपडेट हो गया है: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'आपका Orqevio इंस्टेंस चालू हो गया है।',
      '',
      `  पता          ${address}`,
      `  सेटअप कोड    ${setupCode}`,
      '',
      'इसे खोलें, और कोड व अपना नाम डालें। इसके बाद Orqevio आपको आपकी एक्सेस कुंजी देगा:',
      'उसे अपने पासवर्ड मैनेजर में सेव करें, क्योंकि साइन इन करने के लिए बस वही चाहिए।',
      'इंस्टेंस क्लेम करते ही कोड काम करना बंद कर देता है।',
      '',
      'बाद में:',
      `  ${updateCommand}    आपका इंस्टेंस अपडेट करता है (आपका डेटा बना रहता है)`,
      `  ${recoverCommand}   कुंजी खो जाने पर आपको नया कोड देता है`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `इस फ़ोल्डर में wrangler.jsonc को पढ़ा नहीं जा सका: ${detail}`,
  badRepoName: (name) => `wrangler.jsonc में दिया Worker का नाम (“${name}”) इस्तेमाल नहीं किया जा सकता।`,
  settingSetupCode: 'आपके इंस्टेंस में नया सेटअप कोड सेव हो रहा है…',
  setupCodeFailed: '\nकोड बदला नहीं जा सका। ऊपर Wrangler का संदेश देखें।',
  recovered: (setupCode) =>
    [
      '',
      `नया सेटअप कोड: ${setupCode}`,
      '',
      'अपना इंस्टेंस खोलें, “कुंजी खो गई?” चुनें और नई एक्सेस कुंजी पाने के लिए यह कोड डालें।',
      'हर सेशन साइन आउट हो जाता है; आपका डेटा और आपका वॉल्ट नहीं बदलते।',
      'अगर हो सकता है कि कुंजी किसी और के पास पहुँच गई हो, तो अपने एजेंट भी डिस्कनेक्ट करने के लिए “शायद किसी और के पास है” चुनें।',
    ].join('\n'),
  uninstallNeedsTerminal: 'अनइंस्टॉल करने के लिए पुष्टि के तौर पर इंस्टेंस का नाम टाइप करना होता है: यह कमांड किसी टर्मिनल में चलाएँ।',
  nothingToUninstall: (name) => `इस खाते में “${name}” नाम का कोई इंस्टेंस नहीं है, इसलिए डिलीट करने को कुछ नहीं है।`,
  uninstallWarning: (name, bucket) =>
    [
      `इससे इंस्टेंस “${name}” और उसमें मौजूद सब कुछ हमेशा के लिए डिलीट हो जाएगा:`,
      '  · उसका Worker, आपके वर्कस्पेस, दस्तावेज़, वॉल्ट और एजेंट समेत;',
      `  · उसका बकेट “${bucket}”, अटैचमेंट समेत।`,
      'इसे अनडू नहीं किया जा सकता। अपना वॉल्ट रखना है, तो पहले उससे एक एन्क्रिप्टेड एक्सपोर्ट ले लें।',
      '',
    ].join('\n'),
  askUninstallName: (name) => `पुष्टि के लिए “${name}” टाइप करें: `,
  nothingDeleted: 'कुछ भी डिलीट नहीं किया गया।',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `बकेट “${bucket}” में अब भी अटैचमेंट हैं, और Cloudflare सिर्फ़ खाली बकेट डिलीट करता है। कुछ भी डिलीट नहीं किया गया।`,
      `इसे इन दो में से किसी एक तरीके से खाली करें, फिर ${retryCommand} दोबारा चलाएँ:`,
      '  · अपने इंस्टेंस में: सेटिंग → Orqevio अनइंस्टॉल करें, जिससे उसका बाकी डेटा भी डिलीट हो जाता है;',
      `  · Cloudflare डैशबोर्ड में: R2 → ${bucket} → Settings → Empty Bucket।`,
    ].join('\n'),
  uninstallFailed: '\nअनइंस्टॉल पूरा नहीं हुआ। ऊपर Wrangler का संदेश देखें; आप यह कमांड दोबारा चला सकते हैं।',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `इंस्टेंस “${name}” अनइंस्टॉल हो गया है: उसका Worker और उसका बकेट आपके Cloudflare खाते से हट चुके हैं।`,
      `अगर आप Wrangler को किसी और काम के लिए इस्तेमाल नहीं करते, तो ${logoutCommand} से साइन आउट करें।`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `बकेट “${bucket}” में अब भी अटैचमेंट हैं, और Cloudflare सिर्फ़ खाली बकेट डिलीट करता है।`,
      'इंस्टॉलर आपके इंस्टेंस से उन्हें डिलीट करवा सकता है: वह आपके Cloudflare खाते से इंस्टेंस को इसकी अनुमति देता है, आपकी एक्सेस कुंजी की ज़रूरत के बिना।',
      'किसी और तरीके से करना हो, तो जवाब खाली छोड़ दें।',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `बकेट “${bucket}” में आखिरी 7 रोज़ाना बैकअप, आपके बनाए आखिरी 7 बैकअप और पिछले रिस्टोर से पहले बना बैकअप रखे हैं; बकेट को रहने दें, तो उसी नाम से दोबारा इंस्टॉल किया गया इंस्टेंस उन्हें रिस्टोर कर सकता है। क्या इसके बैकअप भी डिलीट करें?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `बकेट “${bucket}” में अब भी बैकअप हैं, और Cloudflare सिर्फ़ खाली बकेट डिलीट करता है।`,
      'इंस्टॉलर आपके इंस्टेंस से उन्हें डिलीट करवा सकता है: वह आपके Cloudflare खाते से इंस्टेंस को इसकी अनुमति देता है, आपकी एक्सेस कुंजी की ज़रूरत के बिना।',
      'किसी और तरीके से करना हो, तो जवाब खाली छोड़ दें।',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `बकेट “${bucket}” में अब भी बैकअप हैं, और Cloudflare सिर्फ़ खाली बकेट डिलीट करता है। कुछ भी डिलीट नहीं किया गया।`,
      `इसे Cloudflare डैशबोर्ड में खाली करें (R2 → ${bucket} → Settings → Empty Bucket), फिर ${retryCommand} दोबारा चलाएँ।`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `इसके बैकअप बकेट “${bucket}” में ही रहते हैं। उन्हें वापस लाने के लिए, उसी नाम से एक इंस्टेंस इंस्टॉल करें (${installCommand}) और सेटिंग → बैकअप में किसी एक को रिस्टोर करें।`,
      `उन्हें डिलीट करने के लिए, Cloudflare डैशबोर्ड में उस बकेट को खाली करके डिलीट करें: R2 → ${bucket}।`,
    ].join('\n'),
  askAddress: (name) => `आपके इंस्टेंस का पता (जैसे, https://${name}.<आपका-सबडोमेन>.workers.dev): `,
  badAddress: (address) => `“${address}” कोई पता नहीं है: वही पता डालें जो आप ब्राउज़र में खोलते हैं।`,
  notOrqevio: (origin) => `${origin} पर कोई Orqevio इंस्टेंस जवाब नहीं दे रहा है।`,
  otherCopy: (origin, other, name) => `${origin} पर इंस्टेंस “${other}” है, “${name}” नहीं।`,
  copyUnreachable: (origin, detail) => `${origin} पर आपके इंस्टेंस तक नहीं पहुँचा जा सका (${detail})। कुछ भी डिलीट नहीं किया गया।`,
  authorizingCopy: 'आपके Cloudflare खाते से इंस्टेंस को अनुमति दी जा रही है और उसके जवाब का इंतज़ार हो रहा है (कुछ सेकंड)…',
  waitingForCopy: (minutes) => `आपके इंस्टेंस को अभी तक अनुमति नहीं मिली है: Cloudflare को कभी-कभी कुछ मिनट लगते हैं। इंतज़ार जारी है (${minutes} मिनट तक); अभी तक कुछ भी डिलीट नहीं हुआ है।`,
  notThisAccount: (origin, name) => `${origin} इस Cloudflare खाते का इंस्टेंस “${name}” नहीं है: उसे अनुमति नहीं मिली। कुछ भी डिलीट नहीं किया गया।`,
  copyTooOld: (updateCommand) => `आपका इंस्टेंस पुराने वर्शन का है, जो यह काम नहीं कर सकता। इसे ${updateCommand} से अपडेट करें और यह कमांड दोबारा चलाएँ, या ऐप या डैशबोर्ड से बकेट खाली करें।`,
  copyEmptied: 'आपके इंस्टेंस ने अपना डेटा और अटैचमेंट डिलीट कर दिए हैं।',
}
