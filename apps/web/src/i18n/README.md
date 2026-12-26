# Translations

Orqevio speaks the languages in `LOCALES` (`packages/shared/src/locales.ts`). English is
the default, is always bundled and is the reference: every other catalog must have
exactly its keys. A language appears in the app as soon as its folder exists here.

```
src/i18n/locales/<language>/<namespace>.json
```

Namespaces follow the areas of the app: `common` (shared words, dates, colours),
`errors`, `activity`, `shell`, `auth`, `home`, `projects`, `boards`, `docs`, `vault`,
`agents`, `oauth` and `settings`.

`pnpm --filter @orqevio/web test` checks that each catalog has every key of English,
with the same `{{variables}}` and `<tags>`, in every plural form its language needs,
and that no text in `src` skips the catalogs.

## In code

```tsx
const { t } = useTranslation('vault')              // keys of vault.json
const { t } = useTranslation(['vault', 'common'])  // also t('common:actions.cancel')
t('items.count', { count: items.length })
```

- Outside components, `import { t } from 'i18next'` and write the namespace:
  `t('vault:locked')`. Never call `t` at module level: build lists of options inside
  the component, or keep keys in the list and translate when rendering.
- Keys are camelCase, grouped by screen or component (`gate.unlock.title`), and say
  what the text is for, not what it says.
- Whole sentences only. Never join translated fragments or put words around a
  variable in code: word order changes between languages.
- Rich text uses `<Trans>` with named tags, for example
  `"Press <kbd>{{key}}</kbd> to search"` and `components={{ kbd: <Kbd /> }}`.
- Dates, numbers, sizes and lists go through `lib/format.ts` (`relativeTime`,
  `shortDate`, `longDate`, `bytes`, `formatNumber`, `formatList`), which use `Intl`
  in the current language. A component that shows them calls `useTranslation()`,
  so it renders again when the language changes.

## Plurals

i18next picks the form with `Intl.PluralRules`. Give every form the language has:

| Language | Forms |
| --- | --- |
| en, de, nl | `_one`, `_other` |
| es, fr, it, pt | `_one`, `_many`, `_other` (`_many` is for exact millions; usually the same text as `_other`) |
| ja, ko, zh-Hans, zh-Hant | `_other` |
| pl | `_one`, `_few`, `_many`, `_other` |
| sv, tr, hi | `_one`, `_other` |
| id, vi, th | `_other` |
| ru | `_one`, `_few`, `_many`, `_other` (`_one` is also 21, 31…: name the count where it matters) |
| ar | `_zero`, `_one`, `_two`, `_few`, `_many`, `_other` |

A missing form shows the key instead of the text.

## Style

- **English**: American spelling, sentence case, short and friendly, second person.
  Contractions are fine. Typographic apostrophes and quotes: ’ “ ”.
- **Spanish**: Spain, informal *tú*. Quotes « ».
- **French**: *vous*. Quotes « » with a narrow no-break space inside (« texte »), and a narrow
  no-break space before ; : ! ? as French typography requires.
- **Portuguese** (`pt`): Brazilian Portuguese, *você*. Quotes “ ”.
- **Italian**: informal *tu*. Quotes « ».
- **German**: informal *du*, as most modern apps. Quotes „ “.
- **Dutch**: informal *je*/*jij*. Quotes ‘ ’ for short names, “ ” for longer text.
- **Japanese**: polite です/ます form, no spaces between words, full-width punctuation (、。),
  quotes 「 」. Keep product and protocol names (Orqevio, MCP, OAuth, Markdown) in Latin script.
- **Polish**: informal *ty*. Quotes „ ”. Past tense shows gender, so activity lines name the
  author first («{{actor}}: utworzono…»).
- **Korean**: 해요체, noun labels on buttons and menus. No particle after an inserted value
  whose ending it would depend on.
- **Chinese**: `zh-Hans` as written in mainland China, `zh-Hant` as in Taiwan, each with its own
  words (页面 / 頁面, 项目 / 專案). Full-width punctuation; 「 」 in `zh-Hant`.
- **Swedish**: informal *du*. Quotes ” ”.
- **Russian**: *вы*. Quotes « ». History lines name the author first, as verbs would show gender.
- **Turkish**: polite *siz*. Quotes “ ”. No suffix on an inserted value.
- **Indonesian**: *Anda*. Quotes “ ”.
- **Vietnamese**: *bạn*. Quotes “ ”.
- **Arabic**: Modern Standard Arabic, right to left, Latin digits. Quotes « ».
- **Hindi**: *आप*. Quotes “ ”.
- **Thai**: no spaces between words. Quotes “ ”. Gregorian years.
- Keep product words consistent:

| English | es | fr | it | pt | de | nl | ja |
| --- | --- | --- | --- | --- | --- | --- | --- |
| workspace | espacio | espace | spazio | espaço | Arbeitsbereich | werkruimte | ワークスペース |
| project | proyecto | projet | progetto | projeto | Projekt | project | プロジェクト |
| board | tablero | tableau | bacheca | quadro | Board | bord | ボード |
| column | columna | colonne | colonna | coluna | Spalte | kolom | 列 |
| card | tarjeta | carte | scheda | cartão | Karte | kaart | カード |
| label | etiqueta | étiquette | etichetta | etiqueta | Label | label | ラベル |
| checklist | checklist | checklist | checklist | checklist | Checkliste | checklist | チェックリスト |
| page · document | página · documento | page · document | pagina · documento | página · documento | Seite · Dokument | pagina · document | ページ · ドキュメント |
| vault | bóveda | coffre-fort | cassaforte | cofre | Tresor | kluis | 保管庫 |
| master password | contraseña maestra | mot de passe principal | password principale | senha mestra | Master-Passwort | hoofdwachtwoord | マスターパスワード |
| recovery key | clave de recuperación | clé de récupération | chiave di recupero | chave de recuperação | Wiederherstellungsschlüssel | herstelsleutel | 回復キー |
| access key | clave de acceso | clé d’accès | chiave di accesso | chave de acesso | Zugangsschlüssel | toegangssleutel | アクセスキー |
| setup code | código de configuración | code de configuration | codice di configurazione | código de configuração | Einrichtungscode | installatiecode | セットアップコード |
| copy (an installation) | copia | copie | copia | cópia | Instanz | installatie | このOrqevio |
| login (vault item) | credencial | identifiant | login | login | Login | login | ログイン |
| export (vault file) | copia cifrada | export | esportazione | exportação | Export | export | エクスポート |
| agent · token | agente · token | agent · jeton | agente · token | agente · token | Agent · Token | agent · token | エージェント · トークン |
| archive · restore | archivar · restaurar | archiver · restaurer | archiviare · ripristinare | arquivar · restaurar | archivieren · wiederherstellen | archiveren · herstellen | アーカイブ · 復元 |
| Settings | Ajustes | Paramètres | Impostazioni | Configurações | Einstellungen | Instellingen | 設定 |

| English | pl | ko | zh-Hans | zh-Hant |
| --- | --- | --- | --- | --- |
| workspace | przestrzeń robocza | 워크스페이스 | 工作区 | 工作區 |
| project | projekt | 프로젝트 | 项目 | 專案 |
| board | tablica | 보드 | 看板 | 看板 |
| column | kolumna | 열 | 列 | 欄位 |
| card | karta | 카드 | 卡片 | 卡片 |
| label | etykieta | 라벨 | 标签 | 標籤 |
| checklist | lista kontrolna | 체크리스트 | 清单 | 檢查清單 |
| page · document | strona · dokument | 페이지 · 문서 | 页面 · 文档 | 頁面 · 文件 |
| vault | sejf | 보관함 | 保险库 | 保險庫 |
| master password | hasło główne | 마스터 비밀번호 | 主密码 | 主密碼 |
| recovery key | klucz odzyskiwania | 복구 키 | 恢复密钥 | 復原金鑰 |
| access key | klucz dostępu | 액세스 키 | 访问密钥 | 存取金鑰 |
| setup code | kod konfiguracyjny | 초기 설정 코드 | 设置码 | 設定碼 |
| copy (an installation) | instancja | 인스턴스 | 实例 | 站台 |
| agent · token | agent · token | 에이전트 · 토큰 | 智能体 · 令牌 | 代理程式 · 權杖 |
| archive · restore | archiwizuj · przywróć | 아카이브 · 복원 | 归档 · 恢复 | 封存 · 還原 |
| Settings | Ustawienia | 설정 | 设置 | 設定 |

| English | sv | ru | tr | id | vi | ar | hi | th |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| workspace | arbetsyta | рабочее пространство | çalışma alanı | ruang kerja | không gian làm việc | مساحة العمل | वर्कस्पेस | พื้นที่ทำงาน |
| project | projekt | проект | proje | proyek | dự án | مشروع | प्रोजेक्ट | โปรเจกต์ |
| board | tavla | доска | pano | papan | bảng | لوحة | बोर्ड | บอร์ด |
| column | kolumn | колонка | sütun | kolom | cột | عمود | कॉलम | คอลัมน์ |
| card | kort | карточка | kart | kartu | thẻ | بطاقة | कार्ड | การ์ด |
| page · document | sida · dokument | страница · документ | sayfa · belge | halaman · dokumen | trang · tài liệu | صفحة · مستند | पेज · दस्तावेज़ | หน้า · เอกสาร |
| vault | valv | хранилище | kasa | brankas | kho bảo mật | الخزنة | वॉल्ट | ตู้นิรภัย |
| master password | huvudlösenord | мастер-пароль | ana parola | kata sandi utama | mật khẩu chính | كلمة المرور الرئيسية | मास्टर पासवर्ड | รหัสผ่านหลัก |
| recovery key | återställningsnyckel | ключ восстановления | kurtarma anahtarı | kunci pemulihan | khóa khôi phục | مفتاح الاستعادة | रिकवरी कुंजी | คีย์กู้คืน |
| access key | åtkomstnyckel | ключ доступа | erişim anahtarı | kunci akses | khóa truy cập | مفتاح الوصول | एक्सेस कुंजी | คีย์การเข้าถึง |
| setup code | installationskod | код настройки | kurulum kodu | kode penyiapan | mã thiết lập | رمز الإعداد | सेटअप कोड | รหัสตั้งค่า |
| copy (an installation) | instans | экземпляр | kurulum | instans | bản | مثيل | इंस्टेंस | อินสแตนซ์ |
| agent · token | agent · token | агент · токен | ajan · belirteç | agen · token | agent · token | وكيل · رمز مميّز | एजेंट · टोकन | เอเจนต์ · โทเค็น |
| trash | papperskorg | корзина | çöp kutusu | Sampah | thùng rác | سلة المهملات | ट्रैश | ถังขยะ |
| Settings | Inställningar | Настройки | Ayarlar | Pengaturan | Cài đặt | الإعدادات | सेटिंग | การตั้งค่า |

Every language except English and Spanish was translated with care but without a native
speaker yet; reviews by native speakers are welcome.
