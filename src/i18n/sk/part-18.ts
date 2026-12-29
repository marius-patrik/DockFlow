export default {
  security: {
    changePassword: {
      menu: 'Zmeniť heslo',
      title: 'Zmeniť heslo',
      description:
        'Vaše prístupové kľúče, dvojfaktorové overenie aj trezor kľúčenky budú ďalej fungovať. Toto zariadenie zostane prihlásené.',
      current: 'Súčasné heslo',
      currentRequired: 'Zadajte svoje súčasné heslo.',
      next: 'Nové heslo',
      sameAsCurrent: 'Zvoľte heslo odlišné od súčasného.',
      revokeOthers: 'Odhlásiť ostatné zariadenia',
      revokeOthersHint:
        'Odporúčané: všetky ostatné relácie sa skončia, takže staré heslo prestane fungovať všade.',
      cancel: 'Zrušiť',
      submit: 'Zmeniť heslo',
      working: 'Mením…',
      failed: 'Heslo sa nepodarilo zmeniť. Skontrolujte súčasné heslo a skúste to znova.',
      done: 'Heslo bolo zmenené.',
      doneRevoked: 'Heslo bolo zmenené. Ostatné zariadenia boli odhlásené.',
    },
  },
  trust: {
    permission: {
      clipboard: {
        why: 'Vkladajte a kopírujte medzi Dockflow a ostatnými aplikáciami.',
        scope: 'Len keď kopírujete alebo vkladáte.',
        revoke: 'Odvoláte v nastavení webu v prehliadači.',
      },
      notifications: {
        why: 'Upozorní vás, keď úloha skončí.',
        scope: 'Len oznámenia, ktoré povolíte.',
        revoke: 'Vypnete v Predvoľbách alebo v nastavení webu v prehliadači.',
      },
      camera: {
        why: 'Zobrazí vašu kameru v tejto karte.',
        scope: 'Len táto karta, kým je otvorená.',
        revoke: 'Ukončite zdieľanie alebo odvoláte v nastavení webu v prehliadači.',
      },
      microphone: {
        why: 'Počúva vás pre hlasový vstup v tejto karte.',
        scope: 'Len táto karta, počas nahrávania.',
        revoke: 'Zastavte nahrávanie alebo odvoláte v nastavení webu v prehliadači.',
      },
      'agent-files': {
        why: 'Umožní agentovi čítať a upravovať súbory, ktoré zvolíte.',
        scope: 'Len priečinky, ktoré udelíte.',
        revoke: 'Udelenie odvoláte v nastaveniach Agenta.',
      },
      'agent-terminal': {
        why: 'Umožní agentovi spúšťať príkazy, ktoré schválite.',
        scope: 'Len schválené príkazy vo vašom pracovnom priestore.',
        revoke: 'Udelenie odvoláte v nastaveniach Agenta.',
      },
    },
    data: {
      account: {
        label: 'Account data',
        scope: 'Údaje vášho účtu, nastavení a pracovného priestoru na tomto serveri.',
      },
      history: {
        label: 'History',
        scope: 'Nedávne súbory, hľadania a história panelov v tomto zariadení.',
      },
      clipboard: {
        label: 'Clipboard',
        scope: 'Položky schránky, ktoré Dockflow uložil v tomto zariadení.',
      },
      cache: {
        label: 'Cache',
        scope: 'Údaje panelov a náhľady vo vyrovnávacej pamäti tohto zariadenia.',
      },
      settings: {
        label: 'Settings',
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
};
