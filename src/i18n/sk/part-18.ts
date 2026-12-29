export default {
  trust: {
    permission: {
      clipboard: {
        why: 'Vkladanie a kopírovanie medzi Dockflow a ostatnými aplikáciami.',
        scope: 'Iba keď kopírujete alebo vkladáte.',
        revoke: 'Odvoláte v nastaveniach webu v prehliadači.',
      },
      notifications: {
        why: 'Upozornenie, keď úloha skončí.',
        scope: 'Iba oznámenia, ktoré povolíte.',
        revoke: 'Vypnete v Predvoľbách alebo v nastaveniach webu v prehliadači.',
      },
      camera: {
        why: 'Zobrazenie kamery v tejto karte.',
        scope: 'Iba táto karta, kým je otvorená.',
        revoke: 'Ukončite zdieľanie alebo odvolajte v nastaveniach webu v prehliadači.',
      },
      microphone: {
        why: 'Počúvanie pre hlasové zadávanie v tejto karte.',
        scope: 'Iba táto karta, počas nahrávania.',
        revoke: 'Zastavte nahrávanie alebo odvolajte v nastaveniach webu v prehliadači.',
      },
      'agent-files': {
        why: 'Agent môže čítať a upravovať súbory, ktoré vyberiete.',
        scope: 'Iba priečinky, ku ktorým udelíte prístup.',
        revoke: 'Prístup odvoláte v nastaveniach agenta.',
      },
      'agent-terminal': {
        why: 'Agent môže spúšťať príkazy, ktoré schválite.',
        scope: 'Iba schválené príkazy vo vašom pracovnom priestore.',
        revoke: 'Prístup odvoláte v nastaveniach agenta.',
      },
    },
    data: {
      account: {
        label: 'Data účtu',
        scope: 'Váš účet, nastavenia a data pracovného priestoru na tomto serveri.',
      },
      history: {
        label: 'História',
        scope: 'Nedávne súbory, hľadania a história panelov v tomto zariadení.',
      },
      clipboard: {
        label: 'Schránka',
        scope: 'Položky schránky, ktoré Dockflow uložil v tomto zariadení.',
      },
      cache: {
        label: 'Medzipamäť',
        scope: 'Data panelov a náhľady v medzipamäti v tomto zariadení.',
      },
      settings: {
        label: 'Nastavenia',
        scope: 'Predvoľby, profily a klávesové skratky vášho účtu.',
      },
    },
    indicator: {
      privateTab: 'Súkromná karta',
      vaultUnlocked: 'Trezor odomknutý',
      agentRunning: 'Agent beží',
      syncPaused: 'Synchronizácia pozastavená',
    },
  },
  languageMenu: {
    label: 'Jazyk',
    reportIssue: 'Nahlásiť chybu v preklade',
    contribute: 'Prispieť k prekladom',
  },
};
