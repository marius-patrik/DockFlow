/**
 * Where the "+" new-tab button sits in each group tab bar
 * (`appearance.tabPlusAlignment`): 'right' (default) with the layout
 * controls in Dockview's right header-actions slot, or 'after-tabs'
 * immediately after the last tab in the left header-actions slot (which
 * Dockview renders between the tab strip and the flexible void area, so
 * the button hugs the tabs and stays visible when they overflow/scroll).
 * Unknown/missing values (e.g. before the settings.yaml field lands) fall
 * back to 'right'. Live via useSetting; persisted by the settings record.
 */
export type TabPlusAlignment = 'right' | 'after-tabs';
