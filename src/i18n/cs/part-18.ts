export default {
  security: {
    changePassword: {
      menu: 'Změnit heslo',
      title: 'Změnit heslo',
      description:
        'Vaše přístupové klíče, dvoufázové ověření i trezor klíčenky budou dál fungovat. Toto zařízení zůstane přihlášené.',
      current: 'Současné heslo',
      currentRequired: 'Zadejte své současné heslo.',
      next: 'Nové heslo',
      sameAsCurrent: 'Zvolte heslo odlišné od současného.',
      revokeOthers: 'Odhlásit ostatní zařízení',
      revokeOthersHint:
        'Doporučeno: všechna ostatní sezení skončí, takže staré heslo přestane fungovat všude.',
      cancel: 'Zrušit',
      submit: 'Změnit heslo',
      working: 'Měním…',
      failed: 'Heslo se nepodařilo změnit. Zkontrolujte současné heslo a zkuste to znovu.',
      done: 'Heslo bylo změněno.',
      doneRevoked: 'Heslo bylo změněno. Ostatní zařízení byla odhlášena.',
    },
  },
  trust: {
    permission: {
      clipboard: {
        why: 'Vkládejte a kopírujte mezi Dockflow a ostatními aplikacemi.',
        scope: 'Pouze když kopírujete nebo vkládáte.',
        revoke: 'Odvoláte v nastavení webu v prohlížeči.',
      },
      notifications: {
        why: 'Upozorní vás, když úloha skončí.',
        scope: 'Pouze oznámení, která povolíte.',
        revoke: 'Vypnete v Předvolbách nebo v nastavení webu v prohlížeči.',
      },
      camera: {
        why: 'Zobrazí vaši kameru v této kartě.',
        scope: 'Pouze tato karta, dokud je otevřená.',
        revoke: 'Ukončete sdílení nebo odvoláte v nastavení webu v prohlížeči.',
      },
      microphone: {
        why: 'Poslouchá vás pro hlasový vstup v této kartě.',
        scope: 'Pouze tato karta, během nahrávání.',
        revoke: 'Zastavte nahrávání nebo odvoláte v nastavení webu v prohlížeči.',
      },
      'agent-files': {
        why: 'Umožní agentovi číst a upravovat soubory, které zvolíte.',
        scope: 'Pouze složky, které udělíte.',
        revoke: 'Udělění odvoláte v nastavení Agenta.',
      },
      'agent-terminal': {
        why: 'Umožní agentovi spouštět příkazy, které schválíte.',
        scope: 'Pouze schválené příkazy ve vašem pracovním prostoru.',
        revoke: 'Udělění odvoláte v nastavení Agenta.',
      },
    },
    data: {
      account: {
        label: 'Account data',
        scope: 'Data vašeho účtu, nastavení a pracovního prostoru na tomto serveru.',
      },
      history: {
        label: 'History',
        scope: 'Nedávné soubory, hledání a historie panelů v tomto zařízení.',
      },
      clipboard: {
        label: 'Clipboard',
        scope: 'Položky schránky, které Dockflow uložil v tomto zařízení.',
      },
      cache: {
        label: 'Cache',
        scope: 'Data panelů a náhledy v mezipaměti tohoto zařízení.',
      },
      settings: {
        label: 'Settings',
        scope: 'Předvolby, profily a klávesové zkratky vašeho účtu.',
      },
    },
    indicator: {
      privateTab: 'Soukromá karta',
      vaultUnlocked: 'Trezor odemčen',
      agentRunning: 'Agent běží',
      syncPaused: 'Synchronizace pozastavena',
    },
  },
};
