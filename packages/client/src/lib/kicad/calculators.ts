/** Copper resistivity ohm·m at 20 °C and temperature coefficient /°C. */
export const RHO_CU = 1.68e-8;

export const ALPHA_CU = 0.00393;

export const MIL_MM = 0.0254;

/** IPC-2221 Table 6-1 minimum conductor spacing (mm), sea level to 3050 m. */
export const SPACING_TABLE: Array<{
  maxVoltage: number;
  internal: number;
  externalUncoated: number;
  externalCoated: number;
}> = [
  { maxVoltage: 15, internal: 0.05, externalUncoated: 0.1, externalCoated: 0.05 },
  { maxVoltage: 30, internal: 0.05, externalUncoated: 0.1, externalCoated: 0.05 },
  { maxVoltage: 50, internal: 0.1, externalUncoated: 0.6, externalCoated: 0.13 },
  { maxVoltage: 100, internal: 0.2, externalUncoated: 0.6, externalCoated: 0.13 },
  { maxVoltage: 150, internal: 0.2, externalUncoated: 0.6, externalCoated: 0.4 },
  { maxVoltage: 170, internal: 0.2, externalUncoated: 1.25, externalCoated: 0.4 },
  { maxVoltage: 250, internal: 0.2, externalUncoated: 1.25, externalCoated: 0.4 },
  { maxVoltage: 300, internal: 0.2, externalUncoated: 1.25, externalCoated: 0.4 },
  { maxVoltage: 500, internal: 0.25, externalUncoated: 2.5, externalCoated: 0.8 },
];

export const E_SERIES: Record<string, number[]> = {
  E6: [1.0, 1.5, 2.2, 3.3, 4.7, 6.8],
  E12: [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  E24: [
    1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6,
    6.2, 6.8, 7.5, 8.2, 9.1,
  ],
  E96: [
    1.0, 1.02, 1.05, 1.07, 1.1, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.3, 1.33, 1.37, 1.4, 1.43,
    1.47, 1.5, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74, 1.78, 1.82, 1.87, 1.91, 1.96, 2.0, 2.05, 2.1,
    2.15, 2.21, 2.26, 2.32, 2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.8, 2.87, 2.94, 3.01, 3.09,
    3.16, 3.24, 3.32, 3.4, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12, 4.22, 4.32, 4.42, 4.53,
    4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49, 5.62, 5.76, 5.9, 6.04, 6.19, 6.34, 6.49, 6.65,
    6.81, 6.98, 7.15, 7.32, 7.5, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76,
  ],
};

export const COLOUR_DIGITS: Record<string, number> = {
  black: 0,
  brown: 1,
  red: 2,
  orange: 3,
  yellow: 4,
  green: 5,
  blue: 6,
  violet: 7,
  grey: 8,
  white: 9,
};

export const COLOUR_MULTIPLIERS: Record<string, number> = {
  ...Object.fromEntries(Object.entries(COLOUR_DIGITS).map(([name, digit]) => [name, 10 ** digit])),
  gold: 0.1,
  silver: 0.01,
};

export const COLOUR_TOLERANCES: Record<string, number> = {
  brown: 1,
  red: 2,
  green: 0.5,
  blue: 0.25,
  violet: 0.1,
  grey: 0.05,
  gold: 5,
  silver: 10,
};
