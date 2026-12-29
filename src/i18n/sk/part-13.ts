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
  location: { label: 'Aktuálne umiestnenie' },
  sidebarSection: {
    label: 'Zobrazenie bočného panela',
    switch: 'Prepnúť zobrazenie bočného panela',
  },
  services: 'Pripojené služby',
  search: 'Hľadať súbory a príkazy…',
  signInRequired: 'Na použitie tohto panela sa prihláste.',
  keyboardShortcuts: 'Klávesové skratky',
  printShortcuts: 'Tlač',
  sessions: {
    title: 'Zariadenia a relácie',
    description:
      'Všade, kde je tento účet prihlásený. Zrušenie relácie zariadenie odhlási; jeho miestna práca zostane zachovaná.',
    loading: 'Načítavanie relácií…',
    empty: 'Žiadne aktívne relácie — prihláste sa na zariadení a objaví sa tu.',
    current: 'Toto zariadenie',
    since: 'Prihlásené {{date}}',
    revoke: 'Zrušiť reláciu',
    revoking: 'Rušenie…',
    revoked: '{{device}} odhlásené.',
  },
  help: {
    whatsNewOpen: 'Otvoriť',
    filterPlaceholder: 'Filtrovať podľa slova, povrchu alebo dátumu',
    filterEmpty: 'Nič tomuto filtru nezodpovedá. Skúste menej slov.',
    clearFilter: 'Zrušiť filter',
    tutorialTitle: 'Tutoriály panelov',
    tutorialHint:
      'Otvorte panel, vyskúšajte každý krok priamo v ňom a odškrtnite ho. Postup sa ukladá v tomto zariadení.',
    tutorialProgress: 'Hotové {{done}} z {{total}} krokov',
    tutorialComplete: 'Tutoriál dokončený',
    tutorialReset: 'Začať znova',
    tutorialStepDone: 'Označiť krok ako hotový',
    whatsNewPromptTitle_one: 'Novinky: {{count}} zmena od vašej poslednej návštevy',
    whatsNewPromptTitle_few: 'Novinky: {{count}} zmeny od vašej poslednej návštevy',
    whatsNewPromptTitle_many: 'Novinky: {{count}} zmeny od vašej poslednej návštevy',
    whatsNewPromptTitle_other: 'Novinky: {{count}} zmien od vašej poslednej návštevy',
    whatsNewPromptAction: 'Zobraziť novinky',
    whatsNewNew: 'Nové',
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
    exportBackup: 'Exportovať zálohu',
    backupExported: 'Záloha exportovaná — {{count}} miestnych položiek, tajomstvá vynechané',
    restoreBackup: 'Obnoviť zálohu',
    backupRestoreInvalid: 'Tento súbor nie je záloha Dockflow — nič nebolo obnovené',
    backupRestoreConfirmTitle: 'Obnoviť túto zálohu?',
    backupRestoreConfirmBody:
      '{{count}} miestnych položiek z {{date}} nahradí súčasné a Dockflow sa znova načíta, aby ich použil. Tajné a cudzie kľúče v súbore sú odmietnuté.',
    backupRestored: 'Záloha obnovená — {{count}} miestnych položiek',
    contextButton: 'Pomoc pre tento panel',
    searchGroup: 'Pomocník',
    contextOpen: 'Otvoriť {{surface}}',
    contextEmpty: 'Otvorte panel a zvoľte Pomoc pre tento panel — vysvetlenie sa zobrazí tu.',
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
      files: {
        title: 'Súbory',
        summary:
          'Prechádzajte, otvárajte a organizujte pracovný priestor — každý súbor sa otvorí v paneli, ktorý ho upravuje.',
        point1: 'Kliknutím súbor zobrazíte; dvojklik alebo Enter ho nechá otvorený ako kartu.',
        point2:
          'Pravé tlačidlo ponúkne premenovanie, presun, zmazanie a kopírovanie cesty presne pre daný súbor či priečinok.',
        point3:
          'Hľadanie filtruje názvy pri písaní; omnibar hľadá aj v obsahu súborov v celom priestore.',
      },
      git: {
        title: 'Správa verzií',
        summary:
          'Pripravujte zmeny, commitujte a prepínajte vetvy bez opustenia pracovného priestoru.',
        point1:
          'Pripravte súbor alebo jednotlivý hunk, napíšte správu commitu a commitnite — pripravené a nepripravené zmeny zostanú oddelené.',
        point2:
          'Zahodenie sa najprv opýta a pomenuje súbor, takže necommitovaná práca nikdy nezmizne potichu.',
        point3:
          'Vetvy prepínajte alebo vytvárajte z ponuky vetiev; špinavý strom sa vysvetlí, než sa čokoľvek pohne.',
      },
      github: {
        title: 'GitHub',
        summary: 'Issues, pull requesty a Actions pripojeného účtu vedľa vášho kódu.',
        point1:
          'Pripojte sa raz cez device flow — žiadna OAuth aplikácia na vytváranie — a vyberte repozitár.',
        point2:
          'Filtrujte issues a pull requesty, ukladajte často používané filtre a trieďte z klávesnice.',
        point3:
          'Otvorte vlákno, komentujte, kontrolujte checks alebo prejdite na rovnakú stránku na github.com.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Chatujte s modelom alebo kódovacím agentom, ktorý s vaším dovolením číta a mení pracovný priestor.',
        point1: 'Priložte súbory alebo @-zmieňte kontext, aby agent videl presne to, čo myslíte.',
        point2:
          'Žiadosti o oprávnenie pomenujú presnú akciu a rozsah, než čokoľvek pobeží; voľbu si môžete zapamätať.',
        point3:
          'Konverzáciu premenujte, archivujte, exportujte alebo z nej vytvorte vetvu z jej ponuky — originál zostane nedotknutý.',
      },
      browser: {
        title: 'Prehliadač',
        summary:
          'Prehliadajte web v karte, s históriou, záložkami a sťahovaním viazaným na váš účet.',
        point1: 'Do adresného riadku píšte URL alebo hľadané výrazy; zámok ukazuje identitu webu.',
        point2: 'Súkromné karty neukladajú históriu; priblíženie sa pamätá pre každý web.',
        point3:
          'Uložené prihlásenia z Kľúčenky sa vyplnia len na webe, ku ktorému patria, a po vašom potvrdení.',
      },
      terminal: {
        title: 'Terminál',
        summary:
          'Skutočný shell v pracovnom priestore, s rozdelením, profilmi a históriou, ktorá prežije obnovenie.',
        point1:
          'Otvorte ďalší terminál alebo rozdeľte súčasný; každý si drží vlastný shell a priečinok.',
        point2:
          'Hľadajte v histórii výstupu, klikajte na rozpoznané odkazy a kopírujte obvyklými klávesami.',
        point3:
          'Zvonček môže oznamovať v živej oblasti a režim čítačky obrazovky je zapnutý vo východiskovom stave.',
      },
      document: {
        title: 'Dokument',
        summary: 'Píšte dokumenty vizuálne alebo ako zdroj a exportujte vo zvolenom formáte.',
        point1:
          'Štýly, osnova a počet slov zostávajú pri písaní synchronizované; hľadanie a nahrádzanie funguje v celom dokumente.',
        point2: 'Komentáre a sledované zmeny ukážu, kto čo navrhol, než čokoľvek prijmete.',
        point3:
          'Export varuje pred stratovou konverziou, takže prekvapenia s vernosťou prídu pred zápisom súboru.',
      },
      sheet: {
        title: 'Tabuľka',
        summary:
          'Tabuľky so vzorcami, formátovaním a nastavením tlače, uložené s pracovným priestorom.',
        point1:
          'Vzorec začnite znakom = a použite nápovedu funkcií; nastavenie výpočtu je v ponuke panela.',
        point2:
          'Formátujte bunky, ukotvujte priečky a filtrujte rozsahy bez zmeny hodnôt pod nimi.',
        point3:
          'Nastavenie stránky ukáže náhľad prispôsobenia, mierky a okrajov pred tlačou alebo exportom.',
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
      image: {
        title: 'Obrázok',
        summary: 'Upravujte rastrové obrázky s vrstvami, úpravami a exportnými predvoľbami.',
        point1: 'Úpravy sa zobrazujú živo a zostávajú vratné do zlúčenia alebo exportu.',
        point2: 'Štetec, výber a retuš zdieľajú rovnaké ovládanie veľkosti a tvrdosti.',
        point3: 'Exportné predvoľby si pamätajú formát, veľkosť a kvalitu pre každý cieľ.',
      },
      slide: {
        title: 'Prezentácia',
        summary: 'Tvorte prezentácie s predlohami, rozloženiami a poznámkami prednášajúceho.',
        point1: 'Predlohy a rozloženia držia konzistenciu; upravte raz, aktualizuje sa všade.',
        point2: 'Tvary usporiadate, zarovnáte a zoskupíte rovnakým inšpektorom ako inde.',
        point3: 'Prezentujte odtiaľto, alebo exportujte s poznámkami a podkladmi.',
      },
      illustrator: {
        title: 'Vektor',
        summary: 'Kreslite vektorovú grafiku s cestami, prechodmi a vzormi.',
        point1: 'Pero a tvary upravujú skutočné cesty; uzly zostávajú editovateľné.',
        point2: 'Prechody, vzory a vzhľad sa skladajú bez ničenia grafiky.',
        point3: 'Export sa čisto škáluje do SVG, PDF aj rastrových veľkostí.',
      },
      problems: {
        title: 'Problémy',
        summary: 'Všetky diagnostiky z editorov, zostavení a panelov v jednom zozname.',
        point1: 'Filtrujte podľa závažnosti, zdroja alebo súboru; počty sedia s panelmi.',
        point2: 'Výberom problému skočíte na jeho miesto s kontextom.',
        point3: 'Opravené problémy zmiznú po opätovnej kontrole zdroja.',
      },
      remote: {
        title: 'Vzdialený prístup',
        summary: 'Dosiahnite na svoje ďalšie počítače cez Tailscale a SSH z pracovného priestoru.',
        point1: 'Hostitelia ukazujú dostupnosť pred pripojením alebo prepnutím priestoru.',
        point2: 'Súbory, terminál a databáza nasledujú aktívneho hostiteľa.',
        point3: 'Prihlasovacie údaje zostávajú v Keychain; nič sa nepíše ručne do shellu.',
      },
      blender: {
        title: '3D',
        summary: 'Modelujte, tvarujte a vykresľujte 3D scény v pracovnom priestore.',
        point1:
          'Režimy zdieľajú jednu scénu: editácia, tvarovanie aj maľovanie vidia rovnaké objekty.',
        point2: 'Modifikátory a materiály sú nedeštruktívne do ich použitia.',
        point3: 'Predvoľby vykreslenia si pamätajú rozlíšenie, vzorky a formát výstupu.',
      },
      kicad: {
        title: 'PCB',
        summary: 'Navrhujte schémy a dosky s kontrolami pred výrobou.',
        point1: 'Schéma a doska sú synchronné; zmeny netlistu sa ukážu ako rozdiely.',
        point2: 'Kontroly pravidiel pomenujú presnú medzeru alebo spojenie, ktoré zlyháva.',
        point3: 'Výrobné súbory exportujte až po kontrolách alebo prijatí varovaní.',
      },
      cad: {
        title: 'CAD',
        summary: 'Parametrický mechanický návrh so skicami, prvkami a výkresmi.',
        point1: 'Skice riadia prvky; zmena kóty prestaví diel.',
        point2: 'Väzby a merania vysvetlia konflikt skice.',
        point3: 'Výkresy a exporty vychádzajú z rovnakého modelu, nikdy zo zastaranej kópie.',
      },
      music: {
        title: 'Hudba',
        summary: 'Prehrávajte, organizujte a analyzujte hudobnú knižnicu.',
        point1: 'Hľadanie a filtre fungujú naprieč albumami, interpretmi a zoznamami.',
        point2: 'ReplayGain a analýza bežia na pozadí bez blokovania prehrávania.',
        point3: 'Front, obľúbené a história sa synchronizujú s účtom.',
      },
      video: {
        title: 'Video',
        summary: 'Sledujte video s titulkami, kapitolami a spoločným sledovaním.',
        point1: 'Titulkové stopy, posun a veľkosť sa pamätajú pre každý titul.',
        point2: 'Kapitoly a záložky skočia bez straty miesta.',
        point3: 'Miestnosti držia všetkých synchronne; chat zostáva vedľa prehrávača.',
      },
      layout: {
        title: 'Rozloženie',
        summary: 'Usporiadajte panely, bočné lišty a chrome presne podľa seba.',
        point1: 'Panely ťahajte do dlaždíc alebo plávajúcich okien; uloží sa podľa profilu.',
        point2: 'Každý prvok chrome možno presunúť, skryť alebo vrátiť odtiaľto.',
        point3: 'Predchádzajúce a ďalšie usporiadanie prechádza vašu históriu.',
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
    noBookmarks: 'Zatiaľ žiadne záložky — uložte stránku do záložiek a objaví sa tu.',
    noDownloads: 'Zatiaľ žiadne sťahovanie — stiahnuté súbory sa objavia tu.',
    noHistory: 'Zatiaľ žiadna história — navštívené stránky sa objavia tu.',
    privateDescription:
      'Stránky v súkromnej karte používajú oddelené cookies a neukladajú sa do histórie ani obnovenia relácie.',
    privateTab: 'Súkromná karta',
    recent: 'Nedávne',
    reload: 'Znova načítať',
    keepHistory: 'Ponechať históriu',
    removeDownload: 'Odobrať stiahnutie',
    removeHistoryEntry: 'Odobrať položku histórie',
    removeBookmark: 'Odobrať záložku',
    restore: 'Obnoviť',
    restoreSession_one: 'Obnoviť {{count}} kartu z minulej relácie?',
    restoreSession_few: 'Obnoviť {{count}} karty z minulej relácie?',
    restoreSession_many: 'Obnoviť {{count}} karty z minulej relácie?',
    restoreSession_other: 'Obnoviť {{count}} kariet z minulej relácie?',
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
  settingsHistory: {
    empty:
      'Zatiaľ nie sú zaznamenané žiadne zmeny nastavení. Zmeny, ktoré vykonáte, sa objavia tu.',
    revert: 'Vrátiť',
    layer: { default: 'Predvolená vrstva', profile: 'Vrstva profilu', user: 'Vaša úprava' },
    source: { preferences: 'Predvoľby', app: 'V aplikácii' },
  },
  sessionExpiry: {
    expiringTitle: 'Vaša relácia skončí o {{minutes}} min',
    expiredTitle: 'Vaša relácia skončila',
    description:
      'Prihláste sa znova, aby synchronizácia pokračovala — otvorené panely a neuložená práca zostanú bez zmeny.',
    signInAgain: 'Prihlásiť sa znova',
  },
  accountSecurity: {
    passwordTitle: 'Heslo účtu',
    passwordDescription:
      'Zmení heslo pre prihlásenie e-mailom. Prístupové kľúče a autentizačná aplikácia fungujú ďalej; heslo trezoru je samostatné.',
    currentPassword: 'Súčasné heslo',
    newPassword: 'Nové heslo',
    confirmPassword: 'Potvrďte nové heslo',
    revokeOtherSessions: 'Odhlásiť ostatné zariadenia',
    revokeOtherSessionsHint:
      'Ostatné prihlásené zariadenia sa budú musieť prihlásiť znova novým heslom. Toto zariadenie zostáva prihlásené.',
    changePassword: 'Zmeniť heslo účtu',
    passwordChanged: 'Heslo účtu bolo zmenené.',
    currentRequired: 'Zadajte svoje súčasné heslo.',
    newRequired: 'Zadajte nové heslo.',
    newTooShort: 'Použite aspoň {{count}} znakov.',
    newSameAsCurrent: 'Nové heslo sa musí líšiť od súčasného.',
    confirmRequired: 'Zopakujte nové heslo.',
    confirmMismatch: 'Heslá sa nezhodujú.',
    wrongCurrent: 'Súčasné heslo nebolo prijaté. Skontrolujte ho a skúste to znova.',
    noPassword:
      'Tento účet zatiaľ nemá heslo — prihlasuje sa cez poskytovateľa alebo prístupový kľúč, takže nie je čo meniť.',
    changeFailed: 'Heslo sa nepodarilo zmeniť. Skúste to znova.',
    passkeyFirst: 'Prihlásiť sa prístupovým kľúčom',
    passkeyFallback: 'Na tomto zariadení nie je prístupový kľúč? Použite e-mail nižšie.',
    orWithEmail: 'alebo e-mailom',
  },
};
