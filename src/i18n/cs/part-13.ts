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
  sidebarSection: {
    label: 'Zobrazení postranního panelu',
    switch: 'Přepnout zobrazení postranního panelu',
  },
  services: 'Připojené služby',
  search: 'Hledat soubory a příkazy…',
  signInRequired: 'Pro použití tohoto panelu se přihlaste.',
  keyboardShortcuts: 'Klávesové zkratky',
  help: {
    whatsNewOpen: 'Otevřít',
    tutorialTitle: 'Tutoriály panelů',
    tutorialHint:
      'Otevřete panel, vyzkoušejte každý krok přímo v něm a odškrtněte ho. Postup se ukládá v tomto zařízení.',
    tutorialProgress: 'Hotovo {{done}} z {{total}} kroků',
    tutorialComplete: 'Tutoriál dokončen',
    tutorialReset: 'Začít znovu',
    tutorialStepDone: 'Označit krok jako hotový',
    whatsNewPromptTitle: 'Novinky: {{count}} změn od vaší poslední návštěvy',
    whatsNewPromptAction: 'Zobrazit novinky',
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
    contextButton: 'Nápověda pro tento panel',
    searchGroup: 'Nápověda',
    contextOpen: 'Otevřít {{surface}}',
    contextEmpty:
      'Otevřete Klíčenku, Databázi, Diagram nebo Nastavení a zvolte Nápověda pro tento panel.',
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
      git: {
        title: 'Správa zdrojů',
        summary:
          'Připravujte, commitujte a synchronizujte repozitář pracovního prostoru bez opuštění Dockflow.',
        point1:
          'Připravte soubory nebo jednotlivé části a commitujte; seznam se pohybuje při kliknutí a vysvětlí, když git odmítne.',
        point2:
          'Větve, historie a stash žijí ve stejném panelu a konflikty se otevírají v editoru slučování.',
        point3:
          'Synchronizace stáhne a odešle v jedné akci; rozcházející se větev vysvětlí volbu místo tichého selhání.',
      },
      terminal: {
        title: 'Terminál',
        summary: 'Skutečný shell v panelu, na tomto počítači nebo na připojeném SSH hostiteli.',
        point1:
          'Každá karta je vlastní relace; rozdělení nechá dlouho běžící příkazy viditelné vedle práce.',
        point2:
          'Hledání prohledá historii výstupu a odkazy ve výstupu se otevírají v panelu Prohlížeč.',
        point3:
          'Přepnutí hostitele přesměruje nové terminály na ten počítač; běžící relace si nechají původního hostitele.',
      },
      browser: {
        title: 'Prohlížeč',
        summary: 'Webové stránky v kartách vedle vaší práce, s historií, záložkami a stahováním.',
        point1:
          'Adresní řádek při psaní hledá v historii a záložkách; výběr výsledku stránku znovu otevře.',
        point2: 'Klíčenka nabídne přihlášení pro web, na kterém jste, a vyplní ho jen tam.',
        point3: 'Soukromé karty neukládají historii a přiblížení se pamatuje pro každý web zvlášť.',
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
      files: {
        title: 'Průzkumník',
        summary: 'Soubory pracovního prostoru jako strom, vedle nich hledání, osnova a časová osa.',
        point1:
          'Soubor otevřete k úpravám v kartě; pravé tlačítko nabídne přejmenování, duplikaci, smazání i zobrazení.',
        point2:
          'Hledání najde text v celém pracovním prostoru a nahrazení každou změnu předem ukáže.',
        point3:
          'Sekce přetáhněte do jiného pořadí; rozbalení a posun se pamatují pro každý pracovní prostor.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Konverzace s vašimi agenty, s kontextem pracovního prostoru, když ho chcete připojit.',
        point1:
          'Zmínkou souborů nebo panelů připojíte kontext; štítky přesně ukazují, co agent vidí.',
        point2:
          'Žádosti o oprávnění pojmenují nástroj a čekají na vaši volbu; nic neběží bez schválení.',
        point3: 'Konverzaci větvěte z libovolné zprávy, hotové archivujte a přepis exportujte.',
      },
      document: {
        title: 'Dokument',
        summary:
          'Bohaté dokumenty se styly, komentáři a sledovanými změnami, ukládané s pracovním prostorem.',
        point1:
          'Styly drží nadpisy i text konzistentní; změna stylu aktualizuje každý odstavec, který ho používá.',
        point2: 'Komentáře a návrhy žijí vedle textu a vyřeší se bez ztráty diskuse.',
        point3: 'Když dokument opouští Dockflow, exportujte ho do PDF nebo Wordu z nabídky Soubor.',
      },
      sheet: {
        title: 'Tabulka',
        summary: 'Tabulky se vzorci, grafy a nastavením tisku, přepočítávané při psaní.',
        point1: 'Vzorce se přepočítávají živě; chyby pojmenují buňku i příčinu místo holého kódu.',
        point2:
          'Ukotvené panely, filtry a podmíněné formáty udrží velké tabulky čitelné při posunu.',
        point3:
          'Nastavení stránky řídí přizpůsobení, okraje a oblast tisku a náhled odpovídá vytištěné stránce.',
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
    noBookmarks: 'Zatím žádné záložky',
    noDownloads: 'Zatím žádné stažené soubory',
    noHistory: 'Zatím žádná historie',
    privateDescription:
      'Stránky v soukromé kartě používají oddělené cookies a neukládají se do historie ani obnovení relace.',
    privateTab: 'Soukromá karta',
    recent: 'Nedávné',
    reload: 'Znovu načíst',
    remove: 'Odebrat',
    removeBookmark: 'Odebrat záložku',
    restore: 'Obnovit',
    restoreSession: 'Obnovit {{count}} karet z minulé relace?',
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
};
