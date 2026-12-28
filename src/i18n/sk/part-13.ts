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
      docs: 'Dokumentácia',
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
      'Otvorte Kľúčenku, Databázu, Diagram alebo Nastavenia a zvoľte Pomoc pre tento panel.',
    context: {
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
      git: {
        title: 'Správa zdrojov',
        summary:
          'Pripravujte, commitujte a synchronizujte repozitár pracovného priestoru bez opustenia Dockflow.',
        point1:
          'Pripravte súbory alebo jednotlivé časti a commitujte; zoznam sa pohybuje pri kliknutí a vysvetlí, keď git odmietne.',
        point2:
          'Vetvy, história a stash žijú v tom istom paneli a konflikty sa otvárajú v editore zlučovania.',
        point3:
          'Synchronizácia stiahne a odošle v jednej akcii; rozchádzajúca sa vetva vysvetlí voľbu namiesto tichého zlyhania.',
      },
      terminal: {
        title: 'Terminál',
        summary: 'Skutočný shell v paneli, na tomto počítači alebo na pripojenom SSH hostiteľovi.',
        point1:
          'Každá karta je vlastná relácia; rozdelenie nechá dlho bežiace príkazy viditeľné vedľa práce.',
        point2:
          'Hľadanie prehľadá históriu výstupu a odkazy vo výstupe sa otvárajú v paneli Prehliadač.',
        point3:
          'Prepnutie hostiteľa presmeruje nové terminály na ten počítač; bežiace relácie si nechajú pôvodného hostiteľa.',
      },
      browser: {
        title: 'Prehliadač',
        summary: 'Webové stránky v kartách vedľa vašej práce, s históriou, záložkami a sťahovaním.',
        point1:
          'Adresný riadok pri písaní hľadá v histórii a záložkách; výber výsledku stránku znova otvorí.',
        point2: 'Kľúčenka ponúkne prihlásenie pre web, na ktorom ste, a vyplní ho len tam.',
        point3: 'Súkromné karty neukladajú históriu a priblíženie sa pamätá pre každý web zvlášť.',
      },
      appearance: {
        title: 'Vzhľad',
        summary:
          'Téma, hustota, písma a rozloženie prostredia — každá vizuálna voľba na jednom mieste.',
        point1:
          'Profily združujú celý vzhľad; prepnutie nikdy nestratí úpravy, ktoré si každý profil pamätá.',
        point2:
          'Vrstvy farieb, ikon a rozloženia sa skladajú, takže malá úprava neznamená kopírovať celú tému.',
        point3:
          'Zmeny sa živo náhľadujú na skutočnom prostredí a varovania kontrastu pomenujú nečitateľné kombinácie.',
      },
      files: {
        title: 'Prieskumník',
        summary: 'Súbory pracovného priestoru ako strom, vedľa nich hľadanie, osnova a časová os.',
        point1:
          'Súbor otvorte na úpravy v karte; pravé tlačidlo ponúkne premenovanie, duplikáciu, zmazanie aj zobrazenie.',
        point2:
          'Hľadanie nájde text v celom pracovnom priestore a nahradenie každú zmenu vopred ukáže.',
        point3:
          'Sekcie pretiahnite do iného poradia; rozbalenie a posun sa pamätajú pre každý pracovný priestor.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Konverzácie s vašimi agentmi, s kontextom pracovného priestoru, keď ho chcete pripojiť.',
        point1:
          'Zmienkou súborov alebo panelov pripojíte kontext; štítky presne ukazujú, čo agent vidí.',
        point2:
          'Žiadosti o oprávnenie pomenujú nástroj a čakajú na vašu voľbu; nič nebeží bez schválenia.',
        point3: 'Konverzáciu vetvite z ľubovoľnej správy, hotové archivujte a prepis exportujte.',
      },
      document: {
        title: 'Dokument',
        summary:
          'Bohaté dokumenty so štýlmi, komentármi a sledovanými zmenami, ukladané s pracovným priestorom.',
        point1:
          'Štýly držia nadpisy aj text konzistentné; zmena štýlu aktualizuje každý odsek, ktorý ho používa.',
        point2: 'Komentáre a návrhy žijú vedľa textu a vyriešia sa bez straty diskusie.',
        point3: 'Keď dokument opúšťa Dockflow, exportujte ho do PDF alebo Wordu z ponuky Súbor.',
      },
      sheet: {
        title: 'Tabuľka',
        summary: 'Tabuľky so vzorcami, grafmi a nastavením tlače, prepočítavané pri písaní.',
        point1:
          'Vzorce sa prepočítavajú živo; chyby pomenujú bunku aj príčinu namiesto holého kódu.',
        point2:
          'Ukotvené panely, filtre a podmienené formáty udržia veľké tabuľky čitateľné pri posune.',
        point3:
          'Nastavenie stránky riadi prispôsobenie, okraje a oblasť tlače a náhľad zodpovedá vytlačenej stránke.',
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
