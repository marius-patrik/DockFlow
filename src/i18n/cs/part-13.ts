/** Czech translations, part 13 of 17 — merged by ../cs.ts. */
export default {
  repository: {
    tab: {
      overview: 'Přehled',
      files: 'Soubory',
      branches: 'Větve',
      commits: 'Commity',
      tags: 'Tagy',
      issues: 'Issue',
      pulls: 'Pull requesty',
      discussions: 'Diskuze',
      wiki: 'Wiki',
      actions: 'Akce',
      releases: 'Vydání',
      security: 'Zabezpečení',
      projects: 'Projekty',
      insights: 'Statistiky',
      packages: 'Balíčky',
      settings: 'Nastavení',
    },
    minimize: {
      hidden: 'Tento komentář byl skryt.',
      hiddenAs: 'Tento komentář byl skryt jako {{reason}}.',
      show: 'Zobrazit komentář',
      hidePeek: 'Skrýt komentář',
      unhide: 'Zobrazit znovu',
      hideComment: 'Skrýt komentář',
      reason: 'Důvod skrytí',
      spam: 'Spam',
      abuse: 'Zneužití',
      offTopic: 'Mimo téma',
      outdated: 'Zastaralé',
      duplicate: 'Duplicitní',
      resolved: 'Vyřešené',
      couldNotUpdate: 'Viditelnost komentáře se nepodařilo změnit',
    },
  },
  searchView: {
    matchCase: 'Rozlišovat velikost písmen',
    wholeWord: 'Celé slovo',
    regex: 'Regulární výraz',
    include: 'Zahrnout soubory (např. src/**, *.md)',
    exclude: 'Vyloučit soubory (např. **/dist/**)',
    summary: '{{count}} výsledků v {{files}} souborech',
    replacePreview: '{{count}} náhrad v {{files}} souborech',
    replaced: 'Nahrazeno {{count}} výskytů v {{files}} souborech',
    replaceFailed: 'Nahrazení selhalo',
    replaceToggle: 'Nahradit',
    filtersToggle: 'Zahrnout/vyloučit soubory',
    replacePlaceholder: 'Nahradit…',
    preview: 'Náhled',
    replaceAll: 'Nahradit vše',
    useIgnore: 'Použít .gitignore / nastavení vyloučení',
    followSymlinks: 'Následovat symbolické odkazy',
  },
  searchEditor: {
    title: 'Hledání',
    open: 'Otevřít v editoru hledání',
    rerun: 'Spustit hledání znovu',
    query: 'Hledaný výraz',
    contextLines: 'Řádky kontextu',
    hint: 'Zadejte výraz a stiskněte Enter pro hledání v názvech a obsahu souborů.',
  },
  searchReplaceSingle: 'Nahradit',
  editorBreadcrumbs: 'Cesta k souboru',
  location: { label: 'Aktuální umístění' },
  sidebarSection: {
    label: 'Zobrazení postranního panelu',
    switch: 'Přepnout zobrazení postranního panelu',
  },
  services: 'Připojené služby',
  search: 'Hledat soubory a příkazy…',
  signInRequired: 'Pro použití tohoto panelu se přihlaste.',
  keyboardShortcuts: 'Klávesové zkratky',
  printShortcuts: 'Tisk',
  sessions: {
    title: 'Zařízení a relace',
    description:
      'Všude, kde je tento účet přihlášen. Zrušení relace zařízení odhlásí; jeho místní práce zůstane zachována.',
    loading: 'Načítání relací…',
    empty: 'Žádné aktivní relace — přihlaste se na zařízení a objeví se zde.',
    current: 'Toto zařízení',
    since: 'Přihlášeno {{date}}',
    revoke: 'Zrušit relaci',
    revoking: 'Rušení…',
    revoked: '{{device}} odhlášeno.',
  },
  help: {
    whatsNewOpen: 'Otevřít',
    filterPlaceholder: 'Filtrovat podle slova, povrchu nebo data',
    filterEmpty: 'Nic tomuto filtru neodpovídá. Zkuste méně slov.',
    clearFilter: 'Zrušit filtr',
    tutorialTitle: 'Tutoriály panelů',
    tutorialHint:
      'Otevřete panel, vyzkoušejte každý krok přímo v něm a odškrtněte ho. Postup se ukládá v tomto zařízení.',
    tutorialProgress: 'Hotovo {{done}} z {{total}} kroků',
    tutorialComplete: 'Tutoriál dokončen',
    tutorialReset: 'Začít znovu',
    tutorialStepDone: 'Označit krok jako hotový',
    whatsNewPromptTitle_one: 'Novinky: {{count}} změna od vaší poslední návštěvy',
    whatsNewPromptTitle_few: 'Novinky: {{count}} změny od vaší poslední návštěvy',
    whatsNewPromptTitle_many: 'Novinky: {{count}} změny od vaší poslední návštěvy',
    whatsNewPromptTitle_other: 'Novinky: {{count}} změn od vaší poslední návštěvy',
    whatsNewPromptAction: 'Zobrazit novinky',
    whatsNewNew: 'Nové',
    aboutVersionUpdated: 'Verze {{version}} · Aktualizováno {{date}}',
    title: 'Nápověda',
    subtitle: 'Prohlídka, nastavení, novinky a hlášení problému.',
    section: {
      context: 'Tento panel',
      tour: 'Prohlídka',
      setup: 'Kontrolní seznam nastavení',
      'whats-new': 'Novinky',
      docs: 'Dokumentace',
      about: 'O aplikaci',
      report: 'Nahlásit problém',
    },
    tryIt: 'Vyzkoušet',
    openSettings: 'Otevřít Nastavení',
    tourPaletteTitle: 'Paleta příkazů',
    tourPaletteBody: 'Každý panel, příkaz i soubor je na jedno hledání.',
    tourContextTitle: 'Kontextové nabídky',
    tourContextBody:
      'Klikněte pravým tlačítkem na cokoli pro akce právě pro danou věc, včetně Odebrat a Konfigurovat.',
    tourProfilesTitle: 'Profily',
    tourProfilesBody: 'Přepněte celý vzhled a rozložení; každý profil má vlastní nastavení.',
    tourHostsTitle: 'SSH hostitelé',
    tourHostsBody: 'Nasměrujte pracovní plochu na Mac, desktop nebo server přepínačem hostitelů.',
    aboutBody:
      'Pracovní plocha ve stylu desktopu: panely pro kód, dokumenty, tabulky, média a agenty, plně přizpůsobitelná profily, motivy a rozložením.',
    reportBody:
      'Před sdílením si prohlédněte diagnostický balíček. Jen prostředí a stav plochy — žádný účet, cesty, nastavení ani tokeny.',
    reportNote: 'Co se stalo? Co jste očekávali?',
    downloadDiagnostics: 'Stáhnout diagnostiku',
    copyDiagnostics: 'Kopírovat diagnostiku',
    diagnosticsCopied: 'Diagnostika zkopírována',
    exportBackup: 'Exportovat zálohu',
    backupExported: 'Záloha exportována — {{count}} místních položek, tajemství vynechána',
    restoreBackup: 'Obnovit zálohu',
    backupRestoreInvalid: 'Tento soubor není záloha Dockflow — nic nebylo obnoveno',
    backupRestoreConfirmTitle: 'Obnovit tuto zálohu?',
    backupRestoreConfirmBody:
      '{{count}} místních položek z {{date}} nahradí současné a Dockflow se znovu načte, aby je použil. Tajné a cizí klíče v souboru jsou odmítnuty.',
    backupRestored: 'Záloha obnovena — {{count}} místních položek',
    contextButton: 'Nápověda pro tento panel',
    searchGroup: 'Nápověda',
    contextOpen: 'Otevřít {{surface}}',
    contextEmpty: 'Otevřete panel a zvolte Nápověda pro tento panel — vysvětlení se zobrazí zde.',
    context: {
      keychain: {
        title: 'Trezor Klíčenky',
        summary:
          'Hesla, přístupové klíče, karty a poznámky, šifrované v tomto zařízení ještě před synchronizací.',
        point1:
          'Odemkněte heslem trezoru; automatické zamykání a mazání schránky najdete v Nastavení.',
        point2:
          'Položky se vyplňují jen na webu, ke kterému patří, a přístupové klíče přihlašují bez opuštění trezoru.',
        point3:
          'Kontrola hesel označí opakovaná nebo uniklá hesla, abyste nejdřív změnili ta riziková.',
      },
      data: {
        title: 'Databáze',
        summary:
          'Prohlížejte a upravujte PostgreSQL, MySQL a SQLite — uložená připojení, tabulky a SQL konzole.',
        point1:
          'SQL konzole začíná jen pro čtení; zapnutí zápisu se nejdřív zeptá a interní tabulky zůstanou skryté, dokud je v Nastavení nezobrazíte.',
        point2:
          'Upravujte buňky přímo v mřížce, vkládejte a mažte řádky a měňte strukturu tabulek v pohledu Struktura.',
        point3:
          'Na SSH hostiteli znamená připojení na loopback databázi toho hostitele — přepnutí hostitele ho samo přesměruje.',
      },
      flow: {
        title: 'Diagram',
        summary:
          'Kreslete vývojové a další diagramy vizuálně, s textem Mermaid synchronizovaným oběma směry.',
        point1:
          'Přetáhněte tvary z palety, propojte je a upravujte popisky přímo; zarovnání a seskupování udrží velké diagramy přehledné.',
        point2:
          'Přepněte na pohled Mermaid a upravujte jako text — změny se vrátí na plátno a plátno zpět do textu.',
        point3: 'Hotový diagram exportujte jako obrázek nebo zdroj Mermaid z nabídky panelu.',
      },
      settings: {
        title: 'Profily a nastavení',
        summary:
          'Profil je celý vzhled a rozložení — Dockflow, VS Code, macOS, Windows, ChatGPT — s vlastním nastavením.',
        point1:
          'Přepnutí profilu nikdy neztratí úpravy: každý profil si pamatuje vlastní nastavení, vrstvy motivu i rozložení.',
        point2:
          'Skládejte vrstvy barev, ikon, rozložení a kontextových nabídek a výsledek exportujte jako sdílitelný profil.',
        point3:
          'Klikněte pravým tlačítkem na prvek prostředí a odeberte ho nebo nastavte na místě; Úprava rozložení přeskládá vše tažením.',
      },
      files: {
        title: 'Soubory',
        summary:
          'Procházejte, otevírejte a organizujte pracovní prostor — každý soubor se otevře v panelu, který ho upravuje.',
        point1: 'Kliknutím soubor zobrazíte; dvojklik nebo Enter ho nechá otevřený jako kartu.',
        point2:
          'Pravé tlačítko nabídne přejmenování, přesun, smazání a kopírování cesty přesně pro daný soubor či složku.',
        point3:
          'Hledání filtruje názvy při psaní; omnibar hledá i v obsahu souborů v celém prostoru.',
      },
      git: {
        title: 'Správa verzí',
        summary:
          'Připravujte změny, commitujte a přepínejte větve bez opuštění pracovního prostoru.',
        point1:
          'Připravte soubor nebo jednotlivý hunk, napište zprávu commitu a commitněte — připravené a nepřipravené změny zůstanou oddělené.',
        point2:
          'Zahození se nejdřív zeptá a pojmenuje soubor, takže necommitovaná práce nikdy nezmizí potichu.',
        point3:
          'Větve přepínejte nebo vytvářejte z nabídky větví; špinavý strom se vysvětlí, než se cokoli pohne.',
      },
      github: {
        title: 'GitHub',
        summary: 'Issues, pull requesty a Actions připojeného účtu vedle vašeho kódu.',
        point1:
          'Připojte se jednou přes device flow — žádná OAuth aplikace k vytváření — a vyberte repozitář.',
        point2:
          'Filtrujte issues a pull requesty, ukládejte často používané filtry a tříďte z klávesnice.',
        point3:
          'Otevřete vlákno, komentujte, kontrolujte checks nebo přejděte na stejnou stránku na github.com.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Chatujte s modelem nebo kódovacím agentem, který s vaším svolením čte a mění pracovní prostor.',
        point1: 'Přiložte soubory nebo @-zmíněte kontext, aby agent viděl přesně to, co myslíte.',
        point2:
          'Žádosti o oprávnění pojmenují přesnou akci a rozsah, než cokoli poběží; volbu si můžete zapamatovat.',
        point3:
          'Konverzaci přejmenujte, archivujte, exportujte nebo z ní vytvořte větev z její nabídky — originál zůstane nedotčený.',
      },
      browser: {
        title: 'Prohlížeč',
        summary: 'Prohlížejte web v kartě, s historií, záložkami a stahováním vázaným na váš účet.',
        point1: 'Do adresního řádku pište URL nebo hledané výrazy; zámek ukazuje identitu webu.',
        point2: 'Soukromé karty neukládají historii; přiblížení se pamatuje pro každý web.',
        point3:
          'Uložená přihlášení z Klíčenky se vyplní jen na webu, ke kterému patří, a po vašem potvrzení.',
      },
      terminal: {
        title: 'Terminál',
        summary:
          'Skutečný shell v pracovním prostoru, s rozdělením, profily a historií, která přežije obnovení.',
        point1:
          'Otevřete další terminál nebo rozdělte současný; každý si drží vlastní shell a složku.',
        point2:
          'Hledejte v historii výstupu, klikejte na rozpoznané odkazy a kopírujte obvyklými klávesami.',
        point3:
          'Zvonek může oznamovat v živé oblasti a režim čtečky obrazovky je zapnutý ve výchozím stavu.',
      },
      document: {
        title: 'Dokument',
        summary: 'Pište dokumenty vizuálně nebo jako zdroj a exportujte ve zvoleném formátu.',
        point1:
          'Styly, osnova a počet slov zůstávají při psaní synchronizované; hledání a nahrazování funguje v celém dokumentu.',
        point2: 'Komentáře a sledované změny ukážou, kdo co navrhl, než cokoli přijmete.',
        point3:
          'Export varuje před ztrátovou konverzí, takže překvapení s věrností přijdou před zápisem souboru.',
      },
      sheet: {
        title: 'Tabulka',
        summary:
          'Tabulky se vzorci, formátováním a nastavením tisku, uložené s pracovním prostorem.',
        point1:
          'Vzorec začněte znakem = a použijte nápovědu funkcí; nastavení výpočtu je v nabídce panelu.',
        point2: 'Formátujte buňky, ukotvujte příčky a filtrujte rozsahy bez změny hodnot pod nimi.',
        point3:
          'Nastavení stránky ukáže náhled přizpůsobení, měřítka a okrajů před tiskem nebo exportem.',
      },
      appearance: {
        title: 'Vzhled',
        summary:
          'Motiv, hustota, písma a rozložení prostředí — každá vizuální volba na jednom místě.',
        point1:
          'Profily sdružují celý vzhled; přepnutí nikdy neztratí úpravy, které si každý profil pamatuje.',
        point2:
          'Vrstvy barev, ikon a rozložení se skládají, takže malá úprava neznamená kopírovat celý motiv.',
        point3:
          'Změny se živě náhledují na skutečném prostředí a varování kontrastu pojmenují nečitelné kombinace.',
      },
      image: {
        title: 'Obrázek',
        summary: 'Upravujte rastrové obrázky s vrstvami, úpravami a exportními předvolbami.',
        point1: 'Úpravy se zobrazují živě a zůstávají vratné do sloučení nebo exportu.',
        point2: 'Štětec, výběr a retuš sdílejí stejné ovládání velikosti a tvrdosti.',
        point3: 'Exportní předvolby si pamatují formát, velikost a kvalitu pro každý cíl.',
      },
      slide: {
        title: 'Prezentace',
        summary: 'Tvořte prezentace s předlohami, rozvrženími a poznámkami přednášejícího.',
        point1: 'Předlohy a rozvržení drží konzistenci; upravte jednou, aktualizuje se všude.',
        point2: 'Tvary uspořádáte, zarovnáte a seskupíte stejným inspektorem jako jinde.',
        point3: 'Prezentujte odsud, nebo exportujte s poznámkami a podklady.',
      },
      illustrator: {
        title: 'Vektor',
        summary: 'Kreslete vektorovou grafiku s cestami, přechody a vzory.',
        point1: 'Pero a tvary upravují skutečné cesty; uzly zůstávají editovatelné.',
        point2: 'Přechody, vzory a vzhled se skládají bez ničení grafiky.',
        point3: 'Export se čistě škáluje do SVG, PDF i rastrových velikostí.',
      },
      problems: {
        title: 'Problémy',
        summary: 'Všechny diagnostiky z editorů, sestavení a panelů v jednom seznamu.',
        point1: 'Filtrujte podle závažnosti, zdroje nebo souboru; počty sedí s panely.',
        point2: 'Výběrem problému skočíte na jeho místo s kontextem.',
        point3: 'Opravené problémy zmizí po opětovné kontrole zdroje.',
      },
      remote: {
        title: 'Vzdálený přístup',
        summary: 'Dosáhněte na své další počítače přes Tailscale a SSH z pracovního prostoru.',
        point1: 'Hostitelé ukazují dostupnost před připojením nebo přepnutím prostoru.',
        point2: 'Soubory, terminál a databáze následují aktivního hostitele.',
        point3: 'Přihlašovací údaje zůstávají v Keychain; nic se nepíše ručně do shellu.',
      },
      blender: {
        title: '3D',
        summary: 'Modelujte, tvarujte a vykreslujte 3D scény v pracovním prostoru.',
        point1: 'Režimy sdílejí jednu scénu: editace, tvarování i malování vidí stejné objekty.',
        point2: 'Modifikátory a materiály jsou nedestruktivní do jejich použití.',
        point3: 'Předvolby vykreslení si pamatují rozlišení, vzorky a formát výstupu.',
      },
      kicad: {
        title: 'PCB',
        summary: 'Navrhujte schémata a desky s kontrolami před výrobou.',
        point1: 'Schéma a deska jsou synchronní; změny netlistu se ukážou jako rozdíly.',
        point2: 'Kontroly pravidel pojmenují přesnou mezeru nebo spojení, které selhává.',
        point3: 'Výrobní soubory exportujte až po kontrolách nebo přijetí varování.',
      },
      cad: {
        title: 'CAD',
        summary: 'Parametrický mechanický návrh se skicami, prvky a výkresy.',
        point1: 'Skici řídí prvky; změna kóty přestaví díl.',
        point2: 'Vazby a měření vysvětlí konflikt skici.',
        point3: 'Výkresy a exporty vycházejí ze stejného modelu, nikdy ze zastaralé kopie.',
      },
      music: {
        title: 'Hudba',
        summary: 'Přehrávejte, organizujte a analyzujte hudební knihovnu.',
        point1: 'Hledání a filtry fungují napříč alby, interprety a seznamy.',
        point2: 'ReplayGain a analýza běží na pozadí bez blokování přehrávání.',
        point3: 'Fronta, oblíbené a historie se synchronizují s účtem.',
      },
      video: {
        title: 'Video',
        summary: 'Sledujte video s titulky, kapitolami a společným sledováním.',
        point1: 'Titulkové stopy, posun a velikost se pamatují pro každý titul.',
        point2: 'Kapitoly a záložky skočí bez ztráty místa.',
        point3: 'Místnosti drží všechny synchronně; chat zůstává vedle přehrávače.',
      },
      layout: {
        title: 'Rozvržení',
        summary: 'Uspořádejte panely, postranní lišty a chrome přesně podle sebe.',
        point1: 'Panely táhněte do dlaždic nebo plovoucích oken; uloží se podle profilu.',
        point2: 'Každý prvek chrome lze přesunout, skrýt nebo vrátit odsud.',
        point3: 'Předchozí a další uspořádání prochází vaši historii.',
      },
    },
  },
  keyboardShortcutsHint:
    'Aktuální přiřazení včetně vašich změn. Kteroukoli zkratku změníte v Nastavení.',
  searchShortcuts: 'Hledat zkratky…',
  shortcutCustomised: '(upraveno)',
  noShortcutsMatch: 'Žádná zkratka neodpovídá hledání.',
  offlineTitle: 'Jste offline',
  offlineDescription:
    'Místní panely, koncepty a nastavení fungují dál a ukládají se do tohoto zařízení. Synchronizace se po připojení obnoví automaticky.',
  offlineDismiss: 'Zavřít oznámení o offline režimu',
  backOnline: 'Znovu online — synchronizace obnovena',
  reset: 'Resetovat',
  close: 'Zavřít',
  apiStatus: 'Stav API / databáze',
  checking: 'Kontroluji…',
  apiOffline: 'API neběží — spusťte `bun run server` (Postgres je volitelný).',
  browser: {
    adBlockOn: 'blokování reklam zapnuto',
    back: 'Zpět',
    bookmark: 'Přidat záložku',
    bookmarkFailed: 'Záložku se nepodařilo uložit',
    bookmarks: 'Záložky',
    cache: 'Mezipaměť',
    cancel: 'Zrušit',
    clearData: 'Vymazat data prohlížení',
    clearDataDescription:
      'Vyberte, co smazat. Cookies a mezipaměť se mažou v tomto prohlížeči; historie, záložky, stahování a relace z vašeho účtu.',
    clearDataDone: 'Data prohlížení vymazána',
    clearDataFailed: 'Data prohlížení se nepodařilo vymazat',
    clearHistory: 'Vymazat historii',
    clearHistoryDescription: 'Celá historie prohlížení vašeho účtu bude smazána.',
    close: 'Zavřít',
    cookies: 'Cookies a data stránek',
    copyUrl: 'Kopírovat URL',
    devtools: 'DevTools (eruda)',
    devtoolsFailed: 'DevTools se nepodařilo spustit',
    downloadComplete: 'Stažení dokončeno',
    downloadFailed: 'Stažení selhalo',
    downloadPage: 'Stáhnout stránku',
    downloads: 'Stahování',
    engineFailed: 'Prohlížeč se nepodařilo spustit',
    extension: 'rozšíření',
    find: 'Najít na stránce',
    findNext: 'Další',
    findNoResults: 'Žádné výsledky',
    findPlaceholder: 'Najít na stránce…',
    findPrevious: 'Předchozí',
    forward: 'Vpřed',
    hideSidebar: 'Skrýt postranní panel prohlížeče',
    history: 'Historie',
    home: 'Domů',
    loadFailed: 'Stránku se nepodařilo načíst',
    newTab: 'Nová karta',
    noBookmarks: 'Zatím žádné záložky — uložte stránku do záložek a objeví se zde.',
    noDownloads: 'Zatím žádné stahování — stažené soubory se objeví zde.',
    noHistory: 'Zatím žádná historie — navštívené stránky se objeví zde.',
    privateDescription:
      'Stránky v soukromé kartě používají oddělené cookies a neukládají se do historie ani obnovení relace.',
    privateTab: 'Soukromá karta',
    recent: 'Nedávné',
    reload: 'Znovu načíst',
    keepHistory: 'Ponechat historii',
    removeDownload: 'Odebrat stažení',
    removeHistoryEntry: 'Odebrat položku historie',
    removeBookmark: 'Odebrat záložku',
    restore: 'Obnovit',
    restoreSession_one: 'Obnovit {{count}} kartu z minulé relace?',
    restoreSession_few: 'Obnovit {{count}} karty z minulé relace?',
    restoreSession_many: 'Obnovit {{count}} karty z minulé relace?',
    restoreSession_other: 'Obnovit {{count}} karet z minulé relace?',
    searchOrUrl: 'Hledat nebo zadat adresu…',
    searchSidebar: 'Hledat…',
    session: 'Uložená relace',
    showSidebar: 'Zobrazit postranní panel prohlížeče',
    stop: 'Zastavit',
    title: 'Prohlížeč',
    viewSource: 'Zobrazit zdroj',
    viewSourceFailed: 'Zdroj stránky se nepodařilo načíst',
    zoom: 'Přiblížení',
    zoomIn: 'Přiblížit',
    zoomOut: 'Oddálit',
    zoomReset: 'Resetovat přiblížení',
  },
  settingsHistory: {
    empty: 'Zatím nejsou zaznamenány žádné změny nastavení. Změny, které provedete, se objeví zde.',
    revert: 'Vrátit',
    layer: { default: 'Výchozí vrstva', profile: 'Vrstva profilu', user: 'Vaše úprava' },
    source: { preferences: 'Předvolby', app: 'V aplikaci' },
  },
  sessionExpiry: {
    expiringTitle: 'Vaše relace skončí za {{minutes}} min',
    expiredTitle: 'Vaše relace skončila',
    description:
      'Přihlaste se znovu, aby synchronizace pokračovala — otevřené panely a neuložená práce zůstanou beze změny.',
    signInAgain: 'Přihlásit se znovu',
  },
  accountSecurity: {
    passwordTitle: 'Heslo účtu',
    passwordDescription:
      'Změní heslo pro přihlášení e-mailem. Přístupové klíče a autentizační aplikace fungují dál; heslo trezoru je samostatné.',
    currentPassword: 'Současné heslo',
    newPassword: 'Nové heslo',
    confirmPassword: 'Potvrďte nové heslo',
    revokeOtherSessions: 'Odhlásit ostatní zařízení',
    revokeOtherSessionsHint:
      'Ostatní přihlášená zařízení se budou muset přihlásit znovu novým heslem. Toto zařízení zůstává přihlášené.',
    changePassword: 'Změnit heslo účtu',
    passwordChanged: 'Heslo účtu bylo změněno.',
    currentRequired: 'Zadejte své současné heslo.',
    newRequired: 'Zadejte nové heslo.',
    newTooShort: 'Použijte alespoň {{count}} znaků.',
    newSameAsCurrent: 'Nové heslo se musí lišit od současného.',
    confirmRequired: 'Zopakujte nové heslo.',
    confirmMismatch: 'Hesla se neshodují.',
    wrongCurrent: 'Současné heslo nebylo přijato. Zkontrolujte ho a zkuste to znovu.',
    noPassword:
      'Tento účet zatím nemá heslo — přihlašuje se přes poskytovatele nebo přístupový klíč, takže není co měnit.',
    changeFailed: 'Heslo se nepodařilo změnit. Zkuste to znovu.',
    passkeyFirst: 'Přihlásit se přístupovým klíčem',
    passkeyFallback: 'Na tomto zařízení není přístupový klíč? Použijte e-mail níže.',
    orWithEmail: 'nebo e-mailem',
  },
};
