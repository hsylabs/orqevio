import type { Messages } from './types'

export const tr: Messages = {
  help: (defaultName) => `Kendi Orqevio kurulumunuzu Cloudflare hesabınıza yükler.

Kullanım:
  npx create-orqevio                   Yeni bir kurulum yapar
  npx create-orqevio@latest update     Kurulumunuzu en son sürüme günceller (verileriniz korunur)
  npx create-orqevio@latest recover    Erişiminizi kurtarmak için yeni bir kod verir
  npx create-orqevio@latest uninstall  Kurulumunuzu ve içindeki her şeyi siler

Seçenekler:
  --name <name>     Kurulumun adı (varsayılan: ${defaultName}). Adresinin bir parçası olur.
  --account <id>    Birden fazla hesabınız varsa kullanılacak Cloudflare hesabı (veya CLOUDFLARE_ACCOUNT_ID)
  --lang <code>     Bu mesajların dili: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans veya zh-Hant
  -h, --help        Bu yardımı gösterir
  -v, --version     Yüklenen Orqevio sürümünü gösterir

Bir Cloudflare hesabınız olmalı (ücretsiz plan yeterlidir). İlk seferde oturum açabilmeniz
için tarayıcınız açılır.`,
  no: /^[hn]/i,
  yesNo: '[E/h]',
  yes: /^(e|evet|y|yes)[.!]?$/i,
  noYes: '[e/H]',
  extraArgument: (arg) => `Beklenmeyen argüman: “${arg}”.`,
  unknownOption: (option) => `Bilinmeyen seçenek: “${option}”.`,
  missingValue: (option) => `“${option}” için bir değer gerekli.`,
  unknownCommand: (command) => `Bilinmeyen komut: “${command}”.`,
  dryRunOnlyForDeployRepo: '--dry-run yalnızca deploy-repo ile çalışır.',
  unknownLanguage: (language, available) => `Bilinmeyen dil: “${language}”. Şunlardan birini kullanın: ${available}.`,
  needsNode: (minimum, current) => `Node ${minimum} veya üzeri gerekiyor (sizdeki sürüm: ${current}). https://nodejs.org adresinden edinebilirsiniz.`,
  askName: (defaultName) => `Kurulumun adı (${defaultName}): `,
  badName: (name) => `“${name}” ad olarak kullanılamaz.`,
  nameRule: '1 ila 50 küçük harf, rakam veya tire kullanın (başta veya sonda tire olamaz).',
  heading: (action, version, name) =>
    `Orqevio ${version} · “${name}” adlı ${{ install: 'kurulum yapılıyor', update: 'kurulum güncelleniyor', recover: 'kurulumun erişimi kurtarılıyor', uninstall: 'kurulum kaldırılıyor' }[action]}`,
  accountUnreachable: 'Cloudflare hesabınız denetlenemedi. Birkaç dakika sonra yeniden deneyin.',
  askUpdate: (name) => `“${name}” adlı bir kurulumunuz zaten var. Bu sürüme güncellensin mi? Verileriniz korunur.`,
  nothingChanged: 'Hiçbir şey değiştirilmedi. Başka bir kurulum için farklı bir ad kullanın: npx create-orqevio --name <name>',
  copyNotFound: (name, installCommand) => `Bu hesapta “${name}” adlı bir kurulum yok. Kurmak için: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Cloudflare hesabınızda R2 henüz etkin değil; kurulumunuzun ekleri saklamak için R2’ye ihtiyacı var.',
      `Kontrol panelinde R2 → Overview bölümünden etkinleştirin: ${dashboardUrl}`,
      'Dahil olan kullanım ücretsizdir (ayda 10 GB depolama), ancak Cloudflare bir ödeme yöntemi isteyebilir.',
      `Ardından yeniden çalıştırın: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Birazdan açılacak tarayıcıda Cloudflare hesabınızda oturum açın. Tarayıcı açılmazsa aşağıdaki bağlantıyı kendiniz açın…\n',
  signInFailed: (command) => `Cloudflare oturumu açma işlemi tamamlanmadı. Tarayıcı açılmadıysa ${command} ile ayrıca oturum açın, gösterdiği bağlantıyı açın ve bu komutu yeniden çalıştırın.`,
  noAccessToAccount: (account, accounts) => `Bu oturumun “${account}” hesabına erişimi yok. Kullanılabilir hesaplar:\n${accounts}`,
  noAccounts: 'Cloudflare oturumunuzda kullanılabilir bir hesap yok.',
  chooseAccountWithFlag: (accounts) => `Birden fazla Cloudflare hesabınız var. --account <id> ile birini seçin:\n${accounts}`,
  severalAccounts: (accounts) => `Birden fazla Cloudflare hesabınız var:\n${accounts}`,
  whichAccount: (count) => `Hangisi kullanılsın? (1-${count}): `,
  deployFailed: '\nDağıtım başarısız oldu. Yukarıdaki Wrangler mesajına bakın; hiçbir şey kaybetmeden komutu yeniden çalıştırabilirsiniz.',
  workerAddress: (name) => `“${name}” adlı Worker’ınızın adresi (Cloudflare kontrol paneli → Workers & Pages)`,
  updated: (version, address) => `\nKurulumunuz Orqevio ${version} sürümüne güncellendi: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Orqevio kurulumunuz çalışıyor.',
      '',
      `  Adres         ${address}`,
      `  Kurulum kodu  ${setupCode}`,
      '',
      'Adresi açıp kodu ve adınızı girin. Orqevio ardından size erişim anahtarınızı verir:',
      'parola yöneticinize kaydedin, çünkü oturum açmak için gereken tek şey odur.',
      'Kurulumu sahiplendiğiniz anda kod geçersiz olur.',
      '',
      'Daha sonra:',
      `  ${updateCommand}    kurulumunuzu günceller (verileriniz korunur)`,
      `  ${recoverCommand}   anahtarı kaybederseniz yeni bir kod verir`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Bu klasördeki wrangler.jsonc okunamıyor: ${detail}`,
  badRepoName: (name) => `wrangler.jsonc içindeki Worker adı (“${name}”) kullanılamaz.`,
  settingSetupCode: 'Yeni kurulum kodu kaydediliyor…',
  setupCodeFailed: '\nKod değiştirilemedi. Yukarıdaki Wrangler mesajına bakın.',
  recovered: (setupCode) =>
    [
      '',
      `Yeni kurulum kodu: ${setupCode}`,
      '',
      'Kurulumunuzu açın, “Anahtarınızı mı kaybettiniz?” seçeneğine tıklayın ve yeni bir erişim anahtarı almak için bu kodu girin.',
      'Tüm oturumlar kapatılır; verileriniz ve kasanız değişmez.',
      'Anahtar başkasının eline geçmiş olabilirse, ajanlarınızın da bağlantısını kesmek için “Başkasının elinde olabilir” yanıtını verin.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Kaldırmayı onaylamak için kurulumun adını yazmanız gerekir: bu komutu bir terminalde çalıştırın.',
  nothingToUninstall: (name) => `Bu hesapta “${name}” adlı bir kurulum yok, yani silinecek bir şey yok.`,
  uninstallWarning: (name, bucket) =>
    [
      `Bu işlem “${name}” adlı kurulumu içindeki her şeyle birlikte kalıcı olarak siler:`,
      '  · çalışma alanlarınızı, belgelerinizi, kasanızı ve ajanlarınızı barındıran Worker’ı;',
      `  · eklerin bulunduğu “${bucket}” bucket’ını.`,
      'Bu işlem geri alınamaz. Kasanızı saklamak istiyorsanız önce şifreli olarak dışa aktarın.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Onaylamak için “${name}” yazın: `,
  nothingDeleted: 'Hiçbir şey silinmedi.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `“${bucket}” bucket’ında hâlâ ekler var ve Cloudflare yalnızca boş bucket’ları siler. Hiçbir şey silinmedi.`,
      `Aşağıdaki iki yoldan biriyle boşaltın, sonra ${retryCommand} komutunu yeniden çalıştırın:`,
      '  · kurulumunuzda: Ayarlar → Orqevio’yu kaldır; bu, kalan verileri de siler;',
      `  · Cloudflare kontrol panelinde: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nKaldırma tamamlanmadı. Yukarıdaki Wrangler mesajına bakın; komutu yeniden çalıştırabilirsiniz.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `“${name}” adlı kurulum kaldırıldı: Worker’ı ve bucket’ı Cloudflare hesabınızdan silindi.`,
      `Wrangler’ı başka bir şey için kullanmıyorsanız ${logoutCommand} ile oturumu kapatın.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `“${bucket}” bucket’ında hâlâ ekler var ve Cloudflare yalnızca boş bucket’ları siler.`,
      'Yükleyici bunları kurulumunuza sildirebilir: erişim anahtarınıza gerek kalmadan, kurulumu Cloudflare hesabınız üzerinden yetkilendirir.',
      'Başka bir yolla yapmak için yanıtı boş bırakın.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `“${bucket}” bucket’ı son 7 günlük yedeği, sizin aldığınız son 7 yedeği ve son geri yüklemeden önce alınan yedeği saklar; bucket’ı tutarsanız aynı adla yeniden yapacağınız bir kurulum bunları geri yükleyebilir. Yedekleri de silinsin mi?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `“${bucket}” bucket’ında hâlâ yedekler var ve Cloudflare yalnızca boş bucket’ları siler.`,
      'Yükleyici bunları kurulumunuza sildirebilir: erişim anahtarınıza gerek kalmadan, kurulumu Cloudflare hesabınız üzerinden yetkilendirir.',
      'Başka bir yolla yapmak için yanıtı boş bırakın.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `“${bucket}” bucket’ında hâlâ yedekler var ve Cloudflare yalnızca boş bucket’ları siler. Hiçbir şey silinmedi.`,
      `Cloudflare kontrol panelinde boşaltın (R2 → ${bucket} → Settings → Empty Bucket), sonra ${retryCommand} komutunu yeniden çalıştırın.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Yedekleri “${bucket}” bucket’ında duruyor. Onları geri getirmek için aynı adla bir kurulum yapın (${installCommand}) ve Ayarlar → Yedekler bölümünden birini geri yükleyin.`,
      `Silmek için o bucket’ı Cloudflare kontrol panelinde boşaltıp silin: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Kurulumunuzun adresi (örneğin https://${name}.<alt-alan-adınız>.workers.dev): `,
  badAddress: (address) => `“${address}” bir adres değil: tarayıcıda açtığınız adresi kullanın.`,
  notOrqevio: (origin) => `${origin} adresinde yanıt veren bir Orqevio kurulumu yok.`,
  otherCopy: (origin, other, name) => `${origin} adresindeki kurulum “${other}”, “${name}” değil.`,
  copyUnreachable: (origin, detail) => `${origin} adresindeki kurulumunuza ulaşılamadı (${detail}). Hiçbir şey silinmedi.`,
  authorizingCopy: 'Kurulumunuz Cloudflare hesabınız üzerinden yetkilendiriliyor ve yanıt vermesi bekleniyor (birkaç saniye)…',
  waitingForCopy: (minutes) => `Kurulumunuz yetkilendirmeyi henüz almadı: Cloudflare’de bu bazen birkaç dakika sürebiliyor. Beklemeye devam ediliyor (en fazla ${minutes} dakika); henüz hiçbir şey silinmedi.`,
  notThisAccount: (origin, name) => `${origin} adresi bu Cloudflare hesabındaki “${name}” kurulumu değil: yetkilendirmeyi almadı. Hiçbir şey silinmedi.`,
  copyTooOld: (updateCommand) => `Kurulumunuz bunu yapamayan eski bir sürümde. ${updateCommand} ile güncelleyip bu komutu yeniden çalıştırın ya da bucket’ı uygulamadan veya kontrol panelinden boşaltın.`,
  copyEmptied: 'Kurulumunuz verilerini ve eklerini sildi.',
}
