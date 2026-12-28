/** Slovak translations, part 13 of 17 — merged by ../sk.ts. */
export default {
  repository: {
    tab: {
      overview: 'Prehľad',
      files: 'Súbory',
      branches: 'Vetvy',
      commits: 'Commity',
      tags: 'Tagy',
      issues: 'Issue',
      pulls: 'Pull requesty',
      discussions: 'Diskusie',
      wiki: 'Wiki',
      actions: 'Akcie',
      releases: 'Vydania',
      security: 'Zabezpečenie',
      projects: 'Projekty',
      insights: 'Štatistiky',
      packages: 'Balíčky',
      settings: 'Nastavenia',
    },
    minimize: {
      hidden: 'Tento komentár bol skrytý.',
      hiddenAs: 'Tento komentár bol skrytý ako {{reason}}.',
      show: 'Zobraziť komentár',
      hidePeek: 'Skryť komentár',
      unhide: 'Zobraziť znova',
      hideComment: 'Skryť komentár',
      reason: 'Dôvod skrytia',
      spam: 'Spam',
      abuse: 'Zneužitie',
      offTopic: 'Mimo témy',
      outdated: 'Zastarané',
      duplicate: 'Duplicitné',
      resolved: 'Vyriešené',
      couldNotUpdate: 'Viditeľnosť komentára sa nepodarilo zmeniť',
    },
  },
  searchView: {
    matchCase: 'Rozlišovať veľkosť písmen',
    wholeWord: 'Celé slovo',
    regex: 'Regulárny výraz',
    include: 'Zahrnúť súbory (napr. src/**, *.md)',
    exclude: 'Vylúčiť súbory (napr. **/dist/**)',
    summary: '{{count}} výsledkov v {{files}} súboroch',
    replacePreview: '{{count}} náhrad v {{files}} súboroch',
    replaced: 'Nahradených {{count}} výskytov v {{files}} súboroch',
    replaceFailed: 'Nahradenie zlyhalo',
    replaceToggle: 'Nahradiť',
    filtersToggle: 'Zahrnúť/vylúčiť súbory',
    replacePlaceholder: 'Nahradiť…',
    preview: 'Náhľad',
    replaceAll: 'Nahradiť všetko',
    useIgnore: 'Použiť .gitignore / nastavenia vylúčenia',
    followSymlinks: 'Nasledovať symbolické odkazy',
  },
  searchEditor: {
    title: 'Hľadanie',
    open: 'Otvoriť v editore hľadania',
    rerun: 'Spustiť hľadanie znova',
    query: 'Hľadaný výraz',
    contextLines: 'Riadky kontextu',
    hint: 'Zadajte výraz a stlačte Enter pre hľadanie v názvoch a obsahu súborov.',
  },
  searchReplaceSingle: 'Nahradiť',
  editorBreadcrumbs: 'Cesta k súboru',
  sidebarSection: {
    label: 'Zobrazenie bočného panela',
    switch: 'Prepnúť zobrazenie bočného panela',
  },
  services: 'Pripojené služby',
  search: 'Hľadať súbory a príkazy…',
  signInRequired: 'Na použitie tohto panela sa prihláste.',
  keyboardShortcuts: 'Klávesové skratky',
  help: {
    whatsNewOpen: 'Otvoriť',
    tutorialTitle: 'Tutoriály panelov',
    tutorialHint:
      'Otvorte panel, vyskúšajte každý krok priamo v ňom a odškrtnite ho. Postup sa ukladá v tomto zariadení.',
    tutorialProgress: 'Hotové {{done}} z {{total}} krokov',
    tutorialComplete: 'Tutoriál dokončený',
    tutorialReset: 'Začať znova',
    tutorialStepDone: 'Označiť krok ako hotový',
    whatsNewPromptTitle: 'Novinky: {{count}} zmien od vašej poslednej návštevy',
    whatsNewPromptAction: 'Zobraziť novinky',
    aboutVersionUpdated: 'Verzia {{version}} · Aktualizované {{date}}',
    title: 'Pomocník',
    subtitle: 'Prehliadka, nastavenie, novinky a hlásenie problému.',
    section: {
      context: 'Tento panel',
      tour: 'Prehliadka',
      setup: 'Kontrolný zoznam nastavenia',
      'whats-new': 'Novinky',
      about: 'O aplikácii',
      report: 'Nahlásiť problém',
    },
    tryIt: 'Vyskúšať',
    openSettings: 'Otvoriť Nastavenia',
    tourPaletteTitle: 'Paleta príkazov',
    tourPaletteBody: 'Každý panel, príkaz aj súbor je na jedno hľadanie.',
    tourContextTitle: 'Kontextové ponuky',
    tourContextBody:
      'Kliknite pravým tlačidlom na čokoľvek pre akcie práve pre danú vec, vrátane Odstrániť a Konfigurovať.',
    tourProfilesTitle: 'Profily',
    tourProfilesBody: 'Prepnite celý vzhľad a rozloženie; každý profil má vlastné nastavenia.',
    tourHostsTitle: 'SSH hostitelia',
    tourHostsBody: 'Nasmerujte pracovnú plochu na Mac, desktop alebo server prepínačom hostiteľov.',
    aboutBody:
      'Pracovná plocha v štýle desktopu: panely pre kód, dokumenty, tabuľky, médiá a agentov, plne prispôsobiteľná profilmi, témami a rozložením.',
    reportBody:
      'Pred zdieľaním si pozrite diagnostický balíček. Len prostredie a stav plochy — žiadny účet, cesty, nastavenia ani tokeny.',
    reportNote: 'Čo sa stalo? Čo ste očakávali?',
    downloadDiagnostics: 'Stiahnuť diagnostiku',
    copyDiagnostics: 'Kopírovať diagnostiku',
    diagnosticsCopied: 'Diagnostika skopírovaná',
    contextButton: 'Pomoc pre tento panel',
    searchGroup: 'Pomocník',
    contextOpen: 'Otvoriť {{surface}}',
    contextEmpty:
      'Otvorte panel ako Prieskumník, Agent, Prehliadač, Kľúčenku alebo Databázu a zvoľte Pomoc pre tento panel.',
    context: {
      files: {
        title: 'Prieskumník',
        summary:
          'Súbory pracovného priestoru ako strom, vedľa otvorené editory, osnova a časová os.',
        point1:
          'Otvorte súbor na úpravu; pravým tlačidlom premenujete, presuniete, zmažete a použijete ďalšie akcie, s vrátením tam, kde hrozí strata práce.',
        point2:
          'Pretiahnite súbory medzi priečinkami, alebo použite klávesnicu, a indikátor ukáže presne, kam súbor dopadne.',
        point3:
          'Sekcie si pamätajú poradie, rozbalenie aj posun pre každý pracovný priestor, takže strom nájdete tak, ako ste ho nechali.',
      },
      git: {
        title: 'Správa verzií',
        summary:
          'Pripravujte, commitujte a synchronizujte repozitár pracovného priestoru bez opustenia Dockflow.',
        point1:
          'Pripravte alebo odoberte súbor či jednotlivý hunk; zoznamy sa presunú okamžite a pri odmietnutí gitu sa vrátia s vysvetlením.',
        point2:
          'Napíšte správu commitu a commitnite — chytrý commit najprv všetko pripraví a pri zlyhaní prípravy sa zastaví.',
        point3:
          'Vetvy, fetch, pull aj push zvládnete z toho istého panela; neuložené zmeny sa vysvetlia skôr, než prepnutie vetvy niečo stratí.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Chatujte s modelom alebo spustite agentnú reláciu s pracovným priestorom ako kontextom.',
        point1:
          'Priložte súbory alebo spomeňte kontext cez @, aby odpoveď vychádzala z vášho projektu, nie z odhadu.',
        point2:
          'Žiadosti o oprávnenie pomenujú presnú akciu aj jej rozsah skôr, než sa čokoľvek spustí; voľbu si pamätajte len tak široko, ako myslíte.',
        point3:
          'Konverzácie hľadajte, premenujte, archivujte alebo exportujte a z ľubovoľnej správy vytvorte vetvu bez straty originálu.',
      },
      browser: {
        title: 'Prehliadač',
        summary:
          'Webové stránky v kartách vedľa vašej práce, s históriou, záložkami a zoomom pre každý web.',
        point1:
          'Do adresného riadka napíšte hľadanie alebo adresu; zámok a identita webu ukážu, kde skutočne ste.',
        point2:
          'Hľadajte na stránke, uložte záložku alebo do zoznamu na čítanie a nastavte zoom pre daný web — pamätá sa len preň.',
        point3:
          'Súkromné karty vyzerajú viditeľne inak a neukladajú históriu; sťahovanie ukazuje priebeh s akciami otvoriť a zobraziť.',
      },
      terminal: {
        title: 'Terminál',
        summary: 'Skutočný shell v karte, s profilmi, rozdelením a prehľadávateľnou históriou.',
        point1:
          'Kopírujte, vkladajte, mažte a hľadajte z klávesnice; odkazy vo výstupe sú klikateľné a zvonček sa ukáže ako indikátor.',
        point2:
          'Otvorte ďalšie terminály alebo rozdeľte pohľad; každý profil nesie svoj shell, pracovný priečinok a prostredie.',
        point3:
          'Titulok karty sleduje pracovný priečinok a hľadanie v histórii príkazov nájde skôr spustený príkaz.',
      },
      keychain: {
        title: 'Trezor Kľúčenky',
        summary:
          'Heslá, prístupové kľúče, karty a poznámky, šifrované v tomto zariadení ešte pred synchronizáciou.',
        point1:
          'Odomknite heslom trezoru; automatické zamykanie a mazanie schránky nájdete v Nastaveniach.',
        point2:
          'Položky sa vypĺňajú len na webe, ku ktorému patria, a prístupové kľúče prihlasujú bez opustenia trezoru.',
        point3:
          'Kontrola hesiel označí opakované alebo uniknuté heslá, aby ste najprv zmenili tie rizikové.',
      },
      data: {
        title: 'Databáza',
        summary:
          'Prehliadajte a upravujte PostgreSQL, MySQL a SQLite — uložené pripojenia, tabuľky a SQL konzola.',
        point1:
          'SQL konzola začína len na čítanie; zapnutie zápisu sa najprv opýta a interné tabuľky zostanú skryté, kým ich v Nastaveniach nezobrazíte.',
        point2:
          'Upravujte bunky priamo v mriežke, vkladajte a mažte riadky a meňte štruktúru tabuliek v pohľade Štruktúra.',
        point3:
          'Na SSH hostiteľovi znamená pripojenie na loopback databázu toho hostiteľa — prepnutie hostiteľa ho samo presmeruje.',
      },
      flow: {
        title: 'Diagram',
        summary:
          'Kreslite vývojové a ďalšie diagramy vizuálne, s textom Mermaid synchronizovaným oboma smermi.',
        point1:
          'Pretiahnite tvary z palety, prepojte ich a upravujte popisky priamo; zarovnanie a zoskupovanie udrží veľké diagramy prehľadné.',
        point2:
          'Prepnite na pohľad Mermaid a upravujte ako text — zmeny sa vrátia na plátno a plátno späť do textu.',
        point3: 'Hotový diagram exportujte ako obrázok alebo zdroj Mermaid z ponuky panela.',
      },
      settings: {
        title: 'Profily a nastavenia',
        summary:
          'Profil je celý vzhľad a rozloženie — Dockflow, VS Code, macOS, Windows, ChatGPT — s vlastnými nastaveniami.',
        point1:
          'Prepnutie profilu nikdy nestratí úpravy: každý profil si pamätá vlastné nastavenia, vrstvy témy aj rozloženie.',
        point2:
          'Skladajte vrstvy farieb, ikon, rozloženia a kontextových ponúk a výsledok exportujte ako zdieľateľný profil.',
        point3:
          'Kliknite pravým tlačidlom na prvok prostredia a odstráňte ho alebo nastavte na mieste; Úprava rozloženia preskladá všetko ťahaním.',
      },
    },
  },
  keyboardShortcutsHint:
    'Aktuálne priradenia vrátane vašich zmien. Ktorúkoľvek skratku zmeníte v Nastaveniach.',
  searchShortcuts: 'Hľadať skratky…',
  shortcutCustomised: '(upravené)',
  noShortcutsMatch: 'Žiadna skratka nezodpovedá hľadaniu.',
  offlineTitle: 'Ste offline',
  offlineDescription:
    'Miestne panely, koncepty a nastavenia fungujú ďalej a ukladajú sa do tohto zariadenia. Synchronizácia sa po pripojení obnoví automaticky.',
  offlineDismiss: 'Zavrieť oznámenie o offline režime',
  backOnline: 'Znovu online — synchronizácia obnovená',
  reset: 'Resetovať',
  close: 'Zavrieť',
  apiStatus: 'Stav API / databázy',
  checking: 'Kontrolujem…',
  apiOffline: 'API nebeží — spustite `bun run server` (Postgres je voliteľný).',
  browser: {
    adBlockOn: 'blokovanie reklám zapnuté',
    back: 'Späť',
    bookmark: 'Pridať záložku',
    bookmarkFailed: 'Záložku sa nepodarilo uložiť',
    bookmarks: 'Záložky',
    cache: 'Vyrovnávacia pamäť',
    cancel: 'Zrušiť',
    clearData: 'Vymazať dáta prehliadania',
    clearDataDescription:
      'Vyberte, čo zmazať. Cookies a vyrovnávacia pamäť sa mažú v tomto prehliadači; história, záložky, sťahovanie a relácia z vášho účtu.',
    clearDataDone: 'Dáta prehliadania vymazané',
    clearDataFailed: 'Dáta prehliadania sa nepodarilo vymazať',
    clearHistory: 'Vymazať históriu',
    clearHistoryDescription: 'Celá história prehliadania vášho účtu bude zmazaná.',
    close: 'Zavrieť',
    cookies: 'Cookies a dáta stránok',
    copyUrl: 'Kopírovať URL',
    devtools: 'DevTools (eruda)',
    devtoolsFailed: 'DevTools sa nepodarilo spustiť',
    downloadComplete: 'Sťahovanie dokončené',
    downloadFailed: 'Sťahovanie zlyhalo',
    downloadPage: 'Stiahnuť stránku',
    downloads: 'Sťahovanie',
    engineFailed: 'Prehliadač sa nepodarilo spustiť',
    extension: 'rozšírenie',
    find: 'Nájsť na stránke',
    findNext: 'Ďalšie',
    findNoResults: 'Žiadne výsledky',
    findPlaceholder: 'Nájsť na stránke…',
    findPrevious: 'Predchádzajúce',
    forward: 'Vpred',
    hideSidebar: 'Skryť bočný panel prehliadača',
    history: 'História',
    home: 'Domov',
    loadFailed: 'Stránku sa nepodarilo načítať',
    newTab: 'Nová karta',
    noBookmarks: 'Zatiaľ žiadne záložky',
    noDownloads: 'Zatiaľ žiadne stiahnuté súbory',
    noHistory: 'Zatiaľ žiadna história',
    privateDescription:
      'Stránky v súkromnej karte používajú oddelené cookies a neukladajú sa do histórie ani obnovenia relácie.',
    privateTab: 'Súkromná karta',
    recent: 'Nedávne',
    reload: 'Znova načítať',
    remove: 'Odobrať',
    removeBookmark: 'Odobrať záložku',
    restore: 'Obnoviť',
    restoreSession: 'Obnoviť {{count}} kariet z minulej relácie?',
    searchOrUrl: 'Hľadať alebo zadať adresu…',
    searchSidebar: 'Hľadať…',
    session: 'Uložená relácia',
    showSidebar: 'Zobraziť bočný panel prehliadača',
    stop: 'Zastaviť',
    title: 'Prehliadač',
    viewSource: 'Zobraziť zdroj',
    viewSourceFailed: 'Zdroj stránky sa nepodarilo načítať',
    zoom: 'Priblíženie',
    zoomIn: 'Priblížiť',
    zoomOut: 'Oddialiť',
    zoomReset: 'Resetovať priblíženie',
  },
};
