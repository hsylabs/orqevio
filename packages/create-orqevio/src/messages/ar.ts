import type { Messages } from './types'

// Arabic is written right to left: a command that starts with hyphens or ends with «>» is wrapped in
// U+2068…U+2069 inside a sentence, and a line that would start with a Latin word starts with Arabic.
export const ar: Messages = {
  help: (defaultName) => `يثبّت مثيلًا خاصًا بك من Orqevio في حسابك على Cloudflare.

الاستخدام:
  npx create-orqevio                   تثبيت مثيل جديد
  npx create-orqevio@latest update     تحديث مثيلك إلى أحدث إصدار (مع الاحتفاظ ببياناتك)
  npx create-orqevio@latest recover    الحصول على رمز جديد لاستعادة وصولك
  npx create-orqevio@latest uninstall  حذف مثيلك وكل ما فيه

الخيارات:
  --name <name>     اسم المثيل (${defaultName} افتراضيًا). يصبح جزءًا من عنوانه.
  --account <id>    حساب Cloudflare المطلوب استخدامه، إن كان لديك عدة حسابات (أو CLOUDFLARE_ACCOUNT_ID)
  --lang <code>     لغة هذه الرسائل: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans أو zh-Hant
  -h, --help        عرض هذه المساعدة
  -v, --version     عرض إصدار Orqevio الذي سيُثبَّت

تحتاج إلى حساب على Cloudflare (الخطة المجانية تكفي). في المرة الأولى يُفتح متصفحك
لتتمكن من تسجيل الدخول.`,
  // «ى» is what the n key types with an Arabic keyboard.
  no: /^(n|ى|لا(?!زم)|لأ|كلا|كلّا)/i,
  yesNo: '[Y/n]',
  // Only a whole yes: anything else keeps the backups.
  yes: /^(y|yes|نعم|أجل|اجل|أيوه|ايوه)\s*[.!]?$/i,
  noYes: '[y/N]',
  extraArgument: (arg) => `وسيطة غير متوقعة: «\u2068${arg}\u2069».`,
  unknownOption: (option) => `خيار غير معروف: «\u2068${option}\u2069».`,
  missingValue: (option) => `الخيار «\u2068${option}\u2069» يحتاج إلى قيمة.`,
  unknownCommand: (command) => `أمر غير معروف: «\u2068${command}\u2069».`,
  dryRunOnlyForDeployRepo: 'الخيار \u2068--dry-run\u2069 يعمل مع deploy-repo فقط.',
  unknownLanguage: (language, available) => `لغة غير معروفة: «\u2068${language}\u2069». استخدم إحدى هذه اللغات: ${available}.`,
  needsNode: (minimum, current) => `تحتاج إلى Node ${minimum} أو أحدث (لديك ${current}). احصل عليه من https://nodejs.org.`,
  askName: (defaultName) => `اسم المثيل (${defaultName}): `,
  badName: (name) => `لا يمكن استخدام «${name}» اسمًا.`,
  nameRule: 'استخدم من 1 إلى 50 من الأحرف اللاتينية الصغيرة أو الأرقام أو الشرطات (دون شرطة في البداية أو النهاية).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'تثبيت', update: 'تحديث', recover: 'استعادة الوصول إلى', uninstall: 'إلغاء تثبيت' }[action]} المثيل «${name}»`,
  accountUnreachable: 'تعذّر التحقق من حسابك على Cloudflare. حاول مرة أخرى بعد بضع دقائق.',
  askUpdate: (name) => `لديك بالفعل مثيل باسم «${name}». هل تريد تحديثه إلى هذا الإصدار؟ ستبقى بياناتك محفوظة.`,
  nothingChanged: 'لم يتغير شيء. لإنشاء مثيل آخر، استخدم اسمًا آخر: \u2068npx create-orqevio --name <name>\u2069',
  copyNotFound: (name, installCommand) => `لا يوجد مثيل باسم «${name}» في هذا الحساب. لتثبيته: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'لم يُفعَّل R2 بعد في حسابك على Cloudflare، ومثيلك يحتاج إليه لتخزين المرفقات.',
      `فعّله من لوحة التحكم، ضمن R2 → Overview: ${dashboardUrl}`,
      'الاستخدام المشمول مجاني (10 غيغابايت من التخزين شهريًا)، مع أن Cloudflare قد يطلب وسيلة دفع.',
      `ثم شغّل من جديد: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'سجّل الدخول إلى Cloudflare في المتصفح الذي سيُفتح الآن. إن لم يُفتح، فافتح الرابط أدناه بنفسك…\n',
  signInFailed: (command) => `لم يكتمل تسجيل الدخول إلى Cloudflare. إن لم يُفتح المتصفح، فسجّل الدخول على حدة باستخدام ${command}، ثم افتح الرابط الذي يعرضه وشغّل هذا الأمر مجددًا.`,
  noAccessToAccount: (account, accounts) => `لا تملك هذه الجلسة وصولًا إلى الحساب «${account}». الحسابات المتاحة:\n${accounts}`,
  noAccounts: 'لا يوجد أي حساب متاح في جلستك على Cloudflare.',
  chooseAccountWithFlag: (accounts) => `لديك عدة حسابات على Cloudflare. اختر أحدها باستخدام \u2068--account <id>\u2069:\n${accounts}`,
  severalAccounts: (accounts) => `لديك عدة حسابات على Cloudflare:\n${accounts}`,
  whichAccount: (count) => `أيها أستخدم؟ (1-${count}): `,
  deployFailed: '\nفشل النشر. راجع رسالة Wrangler أعلاه؛ يمكنك تشغيل الأمر مجددًا دون أن تفقد شيئًا.',
  workerAddress: (name) => `عنوان الـ Worker المسمّى «${name}» (لوحة تحكم Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nتم تحديث مثيلك إلى Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'مثيلك من Orqevio يعمل الآن.',
      '',
      `  العنوان      ${address}`,
      `  رمز الإعداد  ${setupCode}`,
      '',
      'افتحه وأدخل الرمز واسمك. سيعطيك Orqevio بعد ذلك مفتاح الوصول:',
      'احفظه في مدير كلمات المرور، فهو كل ما تحتاج إليه لتسجيل الدخول.',
      'يتوقف الرمز عن العمل فور امتلاكك المثيل.',
      '',
      'لاحقًا:',
      `  ${updateCommand}    يحدّث مثيلك (تبقى بياناتك محفوظة)`,
      `  ${recoverCommand}   يعطيك رمزًا جديدًا إن فقدت المفتاح`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `تعذّرت قراءة wrangler.jsonc في هذا المجلد: ${detail}`,
  badRepoName: (name) => `لا يمكن استخدام اسم الـ Worker الوارد في wrangler.jsonc («${name}»).`,
  settingSetupCode: 'جارٍ حفظ رمز إعداد جديد في مثيلك…',
  setupCodeFailed: '\nتعذّر تغيير الرمز. راجع رسالة Wrangler أعلاه.',
  recovered: (setupCode) =>
    [
      '',
      `رمز الإعداد الجديد: ${setupCode}`,
      '',
      'افتح مثيلك، واختر «فقدت مفتاحك؟» وأدخل هذا الرمز للحصول على مفتاح وصول جديد.',
      'يُسجَّل خروج كل الجلسات؛ ولا تتغير بياناتك ولا خزنتك.',
      'إن كان من المحتمل أن شخصًا آخر حصل على المفتاح، فأجب «ربما حصل عليه شخص آخر» لفصل وكلائك أيضًا.',
    ].join('\n'),
  uninstallNeedsTerminal: 'لإلغاء التثبيت، تكتب اسم المثيل للتأكيد: شغّل هذا الأمر في طرفية.',
  nothingToUninstall: (name) => `لا يوجد مثيل باسم «${name}» في هذا الحساب، فليس هناك ما يُحذف.`,
  uninstallWarning: (name, bucket) =>
    [
      `سيؤدي هذا إلى حذف المثيل «${name}» نهائيًا بكل ما فيه:`,
      '  · الـ Worker الخاص به، مع مساحات عملك ومستنداتك وخزنتك ووكلائك؛',
      `  · وحاويته «${bucket}» مع المرفقات.`,
      'لا يمكن التراجع عن ذلك. للاحتفاظ بخزنتك، صدّر منها أولًا نسخة مشفّرة.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `اكتب «${name}» للتأكيد: `,
  nothingDeleted: 'لم يُحذف شيء.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `لا تزال الحاوية «${bucket}» تحوي مرفقات، ولا يحذف Cloudflare إلا الحاويات الفارغة. لم يُحذف شيء.`,
      `أفرغها بإحدى هاتين الطريقتين، ثم شغّل ${retryCommand} من جديد:`,
      '  · في مثيلك: الإعدادات ← إلغاء تثبيت Orqevio، وهو يحذف أيضًا بقية بياناته؛',
      `  · في لوحة تحكم Cloudflare، من المسار: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nلم يكتمل إلغاء التثبيت. راجع رسالة Wrangler أعلاه؛ يمكنك تشغيل الأمر مجددًا.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `أُلغي تثبيت المثيل «${name}»: أُزيل الـ Worker الخاص به وحاويته من حسابك على Cloudflare.`,
      `إن لم تكن تستخدم Wrangler في شيء آخر، فسجّل الخروج باستخدام ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `لا تزال الحاوية «${bucket}» تحوي مرفقات، ولا يحذف Cloudflare إلا الحاويات الفارغة.`,
      'يمكن للمثبِّت أن يجعل مثيلك يحذفها: فهو يفوّض المثيل من حسابك على Cloudflare، دون حاجة إلى مفتاح الوصول.',
      'اترك الإجابة فارغة للقيام بذلك بطريقة أخرى.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `تحتفظ الحاوية «${bucket}» بآخر 7 نسخ احتياطية يومية، وآخر 7 أخذتها أنت، والنسخة المأخوذة قبل آخر استعادة؛ إن أبقيتها، يمكن لمثيل تثبّته من جديد بالاسم نفسه أن يستعيدها. هل تحذف نسخها الاحتياطية أيضًا؟`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `لا تزال الحاوية «${bucket}» تحوي نسخًا احتياطية، ولا يحذف Cloudflare إلا الحاويات الفارغة.`,
      'يمكن للمثبِّت أن يجعل مثيلك يحذفها: فهو يفوّض المثيل من حسابك على Cloudflare، دون حاجة إلى مفتاح الوصول.',
      'اترك الإجابة فارغة للقيام بذلك بطريقة أخرى.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `لا تزال الحاوية «${bucket}» تحوي نسخًا احتياطية، ولا يحذف Cloudflare إلا الحاويات الفارغة. لم يُحذف شيء.`,
      `أفرغها في لوحة تحكم Cloudflare من المسار: R2 → ${bucket} → Settings → Empty Bucket، ثم شغّل ${retryCommand} من جديد.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `تبقى النسخ الاحتياطية لهذا المثيل في الحاوية «${bucket}». لاسترجاعها، ثبّت مثيلًا بالاسم نفسه (${installCommand}) واستعد إحداها من: الإعدادات ← النسخ الاحتياطية.`,
      `لحذفها، أفرغ تلك الحاوية واحذفها في لوحة تحكم Cloudflare، من المسار: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `عنوان مثيلك (مثلًا https://${name}.<your-subdomain>.workers.dev): `,
  badAddress: (address) => `«${address}» ليس عنوانًا: استخدم العنوان الذي تفتحه في المتصفح.`,
  notOrqevio: (origin) => `لا يوجد مثيل من Orqevio يستجيب على ${origin}.`,
  otherCopy: (origin, other, name) => `العنوان ${origin} هو للمثيل «${other}»، وليس «${name}».`,
  copyUnreachable: (origin, detail) => `تعذّر الوصول إلى مثيلك على ${origin} (${detail}). لم يُحذف شيء.`,
  authorizingCopy: 'جارٍ تفويض مثيلك من حسابك على Cloudflare وانتظار استجابته (بضع ثوانٍ)…',
  waitingForCopy: (minutes) => `لم يتلقَّ مثيلك التفويض بعد: قد يستغرق Cloudflare أحيانًا بضع دقائق. ما زال الانتظار مستمرًا (حتى ${minutes} دقائق)؛ لم يُحذف شيء بعد.`,
  notThisAccount: (origin, name) => `العنوان ${origin} ليس للمثيل «${name}» في حساب Cloudflare هذا: فهو لم يتلقَّ التفويض. لم يُحذف شيء.`,
  copyTooOld: (updateCommand) => `مثيلك من إصدار أقدم لا يستطيع فعل ذلك. حدّثه باستخدام ${updateCommand} وشغّل هذا الأمر مجددًا، أو أفرغ الحاوية من التطبيق أو من لوحة التحكم.`,
  copyEmptied: 'حذف مثيلك بياناته ومرفقاته.',
}
