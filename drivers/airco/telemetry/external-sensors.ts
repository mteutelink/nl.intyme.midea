export const EXTERNAL_POWER = 'midea_external_power';
export const EXTERNAL_ENERGY = 'midea_external_energy';
export const readings = {
  temperature: ['measure_temperature', -40, 85],
  humidity: ['measure_humidity', 0, 100],
  power: [EXTERNAL_POWER, 0, Infinity],
  energy: [EXTERNAL_ENERGY, 0, Infinity],
} as const;
export type Reading = keyof typeof readings;
