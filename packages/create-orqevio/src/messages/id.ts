import type { Messages } from './types'

export const id: Messages = {
  help: (defaultName) => `Menginstal instans Orqevio milik Anda sendiri di akun Cloudflare Anda.

Cara pakai:
  npx create-orqevio                   Instal instans baru
  npx create-orqevio@latest update     Perbarui instans Anda ke versi terbaru (data Anda tetap ada)
  npx create-orqevio@latest recover    Dapatkan kode baru untuk memulihkan akses
  npx create-orqevio@latest uninstall  Hapus instans Anda beserta semua isinya

Opsi:
  --name <nama>     Nama instans (bawaan: ${defaultName}). Menjadi bagian dari alamatnya.
  --account <id>    Akun Cloudflare yang dipakai, jika Anda punya beberapa (atau CLOUDFLARE_ACCOUNT_ID)
  --lang <kode>     Bahasa pesan ini: en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, zh-Hans, atau zh-Hant
  -h, --help        Tampilkan bantuan ini
  -v, --version     Tampilkan versi Orqevio yang diinstal

Anda memerlukan akun Cloudflare (paket gratis sudah cukup). Saat pertama kali, browser
Anda akan terbuka agar Anda bisa masuk.`,
  // t, tidak, tdk, tak, nggak, ngga, gak, ga, enggak, jangan, batal, and English n/no.
  no: /^(n|(t|tdk|tak|tidak|ga|gak|enggak|engga|kagak|jangan|bukan|batal)\b)/i,
  yesNo: '[Y/t]',
  // Deleting backups needs a whole, clear yes: «ya», «iya», «y», «yes», «hapus» or «ya, hapus», and nothing more.
  yes: /^(y|ya|iya|yes|(ya,? )?hapus)[.!]?$/i,
  noYes: '[y/T]',
  extraArgument: (arg) => `Argumen “${arg}” tidak diharapkan.`,
  unknownOption: (option) => `Opsi “${option}” tidak dikenal.`,
  missingValue: (option) => `Opsi “${option}” memerlukan nilai.`,
  unknownCommand: (command) => `Perintah “${command}” tidak dikenal.`,
  dryRunOnlyForDeployRepo: '--dry-run hanya berlaku untuk deploy-repo.',
  unknownLanguage: (language, available) => `Bahasa “${language}” tidak dikenal. Gunakan salah satu dari: ${available}.`,
  needsNode: (minimum, current) => `Anda memerlukan Node ${minimum} atau yang lebih baru (versi Anda ${current}). Unduh di https://nodejs.org.`,
  askName: (defaultName) => `Nama instans (${defaultName}): `,
  badName: (name) => `“${name}” tidak bisa dipakai sebagai nama.`,
  nameRule: 'Gunakan 1 sampai 50 huruf kecil, angka, atau tanda hubung (tanpa tanda hubung di awal atau akhir).',
  heading: (action, version, name) =>
    `Orqevio ${version} · ${{ install: 'Menginstal', update: 'Memperbarui', recover: 'Memulihkan akses ke', uninstall: 'Meng-uninstal' }[action]} instans “${name}”`,
  accountUnreachable: 'Tidak dapat memeriksa akun Cloudflare Anda. Coba lagi dalam beberapa menit.',
  askUpdate: (name) => `Anda sudah punya instans bernama “${name}”. Perbarui ke versi ini? Data Anda tetap ada.`,
  nothingChanged: 'Tidak ada yang berubah. Untuk instans lain, gunakan nama lain: npx create-orqevio --name <nama>',
  copyNotFound: (name, installCommand) => `Tidak ada instans bernama “${name}” di akun ini. Untuk menginstalnya: ${installCommand}`,
  r2Disabled: (dashboardUrl, retryCommand) =>
    [
      'Akun Cloudflare Anda belum mengaktifkan R2, padahal instans Anda memerlukannya untuk menyimpan lampiran.',
      `Aktifkan di dashboard, di bagian R2 → Overview: ${dashboardUrl}`,
      'Pemakaian yang termasuk di dalamnya gratis (penyimpanan 10 GB per bulan), meskipun Cloudflare mungkin meminta metode pembayaran.',
      `Lalu jalankan lagi: ${retryCommand}`,
    ].join('\n'),
  signInPrompt: 'Masuk ke Cloudflare di browser yang akan terbuka. Jika tidak terbuka, buka sendiri tautan di bawah ini…\n',
  signInFailed: (command) => `Proses masuk ke Cloudflare belum selesai. Jika browser tidak terbuka, masuklah secara terpisah dengan ${command}, buka tautan yang ditampilkannya, lalu jalankan perintah ini lagi.`,
  noAccessToAccount: (account, accounts) => `Sesi ini tidak punya akses ke akun “${account}”. Akun yang tersedia:\n${accounts}`,
  noAccounts: 'Sesi Cloudflare Anda tidak memiliki akun yang tersedia.',
  chooseAccountWithFlag: (accounts) => `Anda punya beberapa akun Cloudflare. Pilih salah satu dengan --account <id>:\n${accounts}`,
  severalAccounts: (accounts) => `Anda punya beberapa akun Cloudflare:\n${accounts}`,
  whichAccount: (count) => `Akun mana yang harus dipakai? (1-${count}): `,
  deployFailed: '\nDeploy gagal. Periksa pesan Wrangler di atas; Anda bisa menjalankan perintahnya lagi tanpa kehilangan apa pun.',
  workerAddress: (name) => `alamat Worker “${name}” Anda (dashboard Cloudflare → Workers & Pages)`,
  updated: (version, address) => `\nInstans Anda sudah diperbarui ke Orqevio ${version}: ${address}`,
  installed: ({ address, setupCode, updateCommand, recoverCommand }) =>
    [
      '',
      'Instans Orqevio Anda sudah berjalan.',
      '',
      `  Alamat           ${address}`,
      `  Kode penyiapan   ${setupCode}`,
      '',
      'Buka alamat itu lalu masukkan kodenya dan nama Anda. Orqevio kemudian memberi Anda kunci akses:',
      'simpan di pengelola kata sandi Anda, karena hanya itu yang Anda perlukan untuk masuk.',
      'Kode tidak berlaku lagi begitu Anda mengklaim instans.',
      '',
      'Nanti:',
      `  ${updateCommand}    memperbarui instans Anda (data Anda tetap ada)`,
      `  ${recoverCommand}   memberi Anda kode baru jika kuncinya hilang`,
    ].join('\n'),
  cannotReadRepoConfig: (detail) => `Tidak dapat membaca wrangler.jsonc di folder ini: ${detail}`,
  badRepoName: (name) => `Nama Worker di wrangler.jsonc (“${name}”) tidak bisa dipakai.`,
  settingSetupCode: 'Menyimpan kode penyiapan baru di instans Anda…',
  setupCodeFailed: '\nKode tidak dapat diubah. Periksa pesan Wrangler di atas.',
  recovered: (setupCode) =>
    [
      '',
      `Kode penyiapan baru: ${setupCode}`,
      '',
      'Buka instans Anda, pilih “Kunci Anda hilang?”, lalu masukkan kode ini untuk mendapatkan kunci akses baru.',
      'Semua sesi dikeluarkan; data dan brankas Anda tidak berubah.',
      'Jika orang lain mungkin pernah memegang kunci itu, pilih “Mungkin orang lain memilikinya” agar agen Anda juga diputuskan.',
    ].join('\n'),
  uninstallNeedsTerminal: 'Untuk uninstal, Anda harus mengetik nama instans sebagai konfirmasi: jalankan perintah ini di terminal.',
  nothingToUninstall: (name) => `Tidak ada instans bernama “${name}” di akun ini, jadi tidak ada yang perlu dihapus.`,
  uninstallWarning: (name, bucket) =>
    [
      `Ini akan menghapus permanen instans “${name}” beserta semua isinya:`,
      '  · Worker-nya, dengan ruang kerja, dokumen, brankas, dan agen Anda;',
      `  · bucket “${bucket}” miliknya, dengan lampirannya.`,
      'Tidak dapat diurungkan. Jika ingin menyimpan brankas, ekspor dulu file terenkripsinya dari brankas.',
      '',
    ].join('\n'),
  askUninstallName: (name) => `Ketik “${name}” untuk konfirmasi: `,
  nothingDeleted: 'Tidak ada yang dihapus.',
  bucketNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `Bucket “${bucket}” masih berisi lampiran, dan Cloudflare hanya bisa menghapus bucket yang kosong. Tidak ada yang dihapus.`,
      `Kosongkan dengan salah satu dari dua cara ini, lalu jalankan ${retryCommand} lagi:`,
      '  · di instans Anda: Pengaturan → Uninstal Orqevio, yang juga menghapus sisa datanya;',
      `  · di dashboard Cloudflare: R2 → ${bucket} → Settings → Empty Bucket.`,
    ].join('\n'),
  uninstallFailed: '\nUninstal belum selesai. Periksa pesan Wrangler di atas; Anda bisa menjalankan perintahnya lagi.',
  uninstalled: (name, logoutCommand) =>
    [
      '',
      `Instans “${name}” sudah di-uninstal: Worker dan bucket-nya sudah tidak ada di akun Cloudflare Anda.`,
      `Jika Anda tidak memakai Wrangler untuk hal lain, keluar dengan ${logoutCommand}.`,
    ].join('\n'),
  emptyingThroughCopy: (bucket) =>
    [
      '',
      `Bucket “${bucket}” masih berisi lampiran, dan Cloudflare hanya bisa menghapus bucket yang kosong.`,
      'Penginstal bisa meminta instans Anda menghapusnya: instans diberi otorisasi dari akun Cloudflare Anda, tanpa perlu kunci akses Anda.',
      'Biarkan jawaban kosong untuk melakukannya dengan cara lain.',
    ].join('\n'),
  askDeleteBackups: (bucket) =>
    `Bucket “${bucket}” menyimpan 7 cadangan harian terakhir, 7 cadangan terakhir yang Anda buat, dan cadangan yang dibuat sebelum pemulihan terakhir; jika bucket dipertahankan, instans yang Anda instal lagi dengan nama yang sama dapat memulihkannya. Hapus juga cadangannya?`,
  emptyingBackupsThroughCopy: (bucket) =>
    [
      '',
      `Bucket “${bucket}” masih berisi cadangan, dan Cloudflare hanya bisa menghapus bucket yang kosong.`,
      'Penginstal bisa meminta instans Anda menghapusnya: instans diberi otorisasi dari akun Cloudflare Anda, tanpa perlu kunci akses Anda.',
      'Biarkan jawaban kosong untuk melakukannya dengan cara lain.',
    ].join('\n'),
  backupsNotEmpty: (bucket, retryCommand) =>
    [
      '',
      `Bucket “${bucket}” masih berisi cadangan, dan Cloudflare hanya bisa menghapus bucket yang kosong. Tidak ada yang dihapus.`,
      `Kosongkan di dashboard Cloudflare (R2 → ${bucket} → Settings → Empty Bucket), lalu jalankan ${retryCommand} lagi.`,
    ].join('\n'),
  backupsKept: (bucket, installCommand) =>
    [
      `Cadangannya tetap ada di bucket “${bucket}”. Untuk mengembalikannya, instal instans dengan nama yang sama (${installCommand}) lalu pulihkan salah satunya di Pengaturan → Cadangan.`,
      `Untuk menghapusnya, kosongkan dan hapus bucket itu di dashboard Cloudflare: R2 → ${bucket}.`,
    ].join('\n'),
  askAddress: (name) => `Alamat instans Anda (misalnya https://${name}.<subdomain-anda>.workers.dev): `,
  badAddress: (address) => `“${address}” bukan alamat: gunakan alamat yang Anda buka di browser.`,
  notOrqevio: (origin) => `Tidak ada instans Orqevio yang menjawab di ${origin}.`,
  otherCopy: (origin, other, name) => `${origin} adalah instans “${other}”, bukan “${name}”.`,
  copyUnreachable: (origin, detail) => `Tidak dapat menghubungi instans Anda di ${origin} (${detail}). Tidak ada yang dihapus.`,
  authorizingCopy: 'Memberi otorisasi kepada instans Anda dari akun Cloudflare Anda dan menunggu jawabannya (beberapa detik)…',
  waitingForCopy: (minutes) => `Instans Anda belum menerima otorisasi: Cloudflare kadang butuh beberapa menit. Masih menunggu (hingga ${minutes} menit); belum ada yang dihapus.`,
  notThisAccount: (origin, name) => `${origin} bukan instans “${name}” di akun Cloudflare ini: ia tidak menerima otorisasi. Tidak ada yang dihapus.`,
  copyTooOld: (updateCommand) => `Instans Anda dari versi lama yang belum bisa melakukan ini. Perbarui dengan ${updateCommand} lalu jalankan perintah ini lagi, atau kosongkan bucket dari aplikasi atau dashboard.`,
  copyEmptied: 'Instans Anda sudah menghapus data dan lampirannya.',
}
