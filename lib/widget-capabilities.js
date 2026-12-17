'use strict';

// Custom capability metadata comes from the composed Homey manifest.
// The seven native capabilities and UI-specific fan scale are the only
// widget-specific definitions. Energy quality is shown via sensorSources.
const custom = {...require('../app.json').capabilities};
delete custom.midea_energy_quality;

module.exports = {
  ...custom,
  onoff: {
    type: 'boolean',
    title: {
      en: 'Power',
      nl: 'Aan/uit',
    },
    setable: true,
  },
  target_temperature: {
    type: 'number',
    title: {
      en: 'Target',
      nl: 'Gewenst',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: true,
    min: 16,
    max: 30,
    step: 0.5,
  },
  measure_temperature: {
    type: 'number',
    title: {
      en: 'Indoor',
      nl: 'Binnen',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
  },
  'measure_temperature.outside': {
    type: 'number',
    title: {
      en: 'Outdoor',
      nl: 'Buiten',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
  },
  measure_power: {
    type: 'number',
    title: {
      en: 'Power',
      nl: 'Vermogen',
    },
    units: {
      en: 'W',
      nl: 'W',
    },
    setable: false,
  },
  meter_power: {
    type: 'number',
    title: {
      en: 'Total energy',
      nl: 'Totaal energie',
    },
    units: {
      en: 'kWh',
      nl: 'kWh',
    },
    setable: false,
  },
  measure_humidity: {
    type: 'number',
    title: {
      en: 'Humidity',
      nl: 'Luchtvochtigheid',
    },
    units: {
      en: '%',
      nl: '%',
    },
    setable: false,
  },
  thermostat_fan_speed_percentage: {
    ...custom.thermostat_fan_speed_percentage,
    max: 100,
    step: 1,
  },
};
