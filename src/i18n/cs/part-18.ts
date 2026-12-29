export default {
  trust: {
    permission: {
      clipboard: {
        why: 'Vkládání a kopírování mezi Dockflow a ostatními aplikacemi.',
        scope: 'Pouze když kopírujete nebo vkládáte.',
        revoke: 'Odvoláte v nastavení webu v prohlížeči.',
      },
      notifications: {
        why: 'Upozornění, když úloha skončí.',
        scope: 'Pouze oznámení, která povolíte.',
        revoke: 'Vypnete v Předvolbách nebo v nastavení webu v prohlížeči.',
      },
      camera: {
        why: 'Zobrazení kamery v této kartě.',
        scope: 'Pouze tato karta, dokud je otevřená.',
        revoke: 'Ukončete sdílení nebo odvolejte v nastavení webu v prohlížeči.',
      },
      microphone: {
        why: 'Poslech pro hlasové zadávání v této kartě.',
        scope: 'Pouze tato karta, během nahrávání.',
        revoke: 'Zastavte nahrávání nebo odvolejte v nastavení webu v prohlížeči.',
      },
      'agent-files': {
        why: 'Agent může číst a upravovat soubory, které vyberete.',
        scope: 'Pouze složky, ke kterým udělíte přístup.',
        revoke: 'Přístup odvoláte v nastavení agenta.',
      },
      'agent-terminal': {
        why: 'Agent může spouštět příkazy, které schválíte.',
        scope: 'Pouze schválené příkazy ve vašem pracovním prostoru.',
        revoke: 'Přístup odvoláte v nastavení agenta.',
      },
    },
    data: {
      account: {
        label: 'Data účtu',
        scope: 'Váš účet, nastavení a data pracovního prostoru na tomto serveru.',
      },
      history: {
        label: 'Historie',
        scope: 'Nedávné soubory, hledání a historie panelů v tomto zařízení.',
      },
      clipboard: {
        label: 'Schránka',
        scope: 'Položky schránky, které Dockflow uložil v tomto zařízení.',
      },
      cache: {
        label: 'Mezipaměť',
        scope: 'Data panelů a náhledy v mezipaměti v tomto zařízení.',
      },
      settings: {
        label: 'Nastavení',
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
  languageMenu: {
    label: 'Jazyk',
    reportIssue: 'Nahlásit chybu v překladu',
    contribute: 'Přispět k překladům',
  },
};
