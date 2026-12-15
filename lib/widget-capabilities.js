'use strict';
module.exports = {
  midea_defrost_phase: {
    type: 'number',
    title: {
      en: 'Defrost phase (experimental)',
      nl: 'Ontdooifase (experimenteel)',
    },
    getable: true,
    setable: false,
    uiComponent: 'sensor',
    insights: true,
    decimals: 0,
    icon: '/assets/capabilities/midea_defrost_phase.svg',
  },
  measure_outdoor_fan_target_speed: {
    type: 'number',
    title: {
      en: 'Outdoor fan target speed',
      nl: 'Gewenst buitenventilatortoerental',
    },
    getable: true,
    setable: false,
    uiComponent: 'sensor',
    insights: true,
    decimals: 0,
    units: {en: 'rpm', nl: 'rpm'},
    icon: '/assets/capabilities/measure_outdoor_fan_target_speed.svg',
  },
  measure_compressor_total_hours: {
    type: 'number',
    title: {
      en: 'Compressor total hours (experimental)',
      nl: 'Totale compressordraaitijd (experimenteel)',
    },
    getable: true,
    setable: false,
    uiComponent: 'sensor',
    insights: true,
    decimals: 0,
    units: {en: 'h', nl: 'h'},
    icon: '/assets/capabilities/measure_compressor_total_hours.svg',
  },
  measure_compressor_runtime: {
    type: 'number',
    title: {
      en: 'Compressor cycle runtime',
      nl: 'Compressordraaitijd huidige cyclus',
    },
    getable: true,
    setable: false,
    uiComponent: 'sensor',
    insights: true,
    decimals: 0,
    units: {en: 's', nl: 's'},
    icon: '/assets/capabilities/measure_compressor_runtime.svg',
  },
  thermostat_fan_speed_percentage: {
    type: 'number',
    title: {
      en: 'Fan speed (0 = Auto)',
      nl: 'Ventilatorsnelheid (0 = auto)',
    },
    setable: true,
    min: 0,
    max: 100,
    step: 1,
    decimals: 0,
    units: {
      en: '%',
      nl: '%',
    },
  },
  thermostat_boost: {
    type: 'boolean',
    title: {
      en: 'Boost Mode',
      nl: 'Turbo modus',
    },
    setable: true,
  },
  thermostat_eco: {
    type: 'boolean',
    title: {
      en: 'ECO Mode',
      nl: 'ECO Modus',
    },
    setable: true,
  },
  thermostat_fan_speed: {
    type: 'enum',
    title: {
      en: 'Fan speed',
      nl: 'Ventilatorsnelheid',
    },
    setable: true,
    values: [
      {
        id: 'silent',
        title: {
          en: 'Silent (20%)',
          nl: 'Stil (20%)',
        },
      },
      {
        id: 'low',
        title: {
          en: 'Low (40%)',
          nl: 'Langzaam (40%)',
        },
      },
      {
        id: 'medium',
        title: {
          en: 'Medium (60%)',
          nl: 'Gemiddeld (60%)',
        },
      },
      {
        id: 'high',
        title: {
          en: 'High (80%)',
          nl: 'Hoog (80%)',
        },
      },
      {
        id: 'full',
        title: {
          en: 'Turbo (100%)',
          nl: 'Turbo (100%)',
        },
      },
      {
        id: 'auto',
        title: {
          en: 'Auto',
          nl: 'Automatisch',
        },
      },
    ],
  },
  thermostat_freeze_protection: {
    type: 'boolean',
    title: {
      en: 'Freeze Protection Mode',
      nl: 'Bescherming tegen bevriezen',
    },
    setable: true,
  },
  thermostat_mode: {
    type: 'enum',
    title: {
      en: 'Thermostat Mode',
      nl: 'Thermostaat modus',
    },
    setable: true,
    values: [
      {
        id: 'off',
        title: {
          en: 'Off',
          nl: 'Uit',
        },
      },
      {
        id: 'heat',
        title: {
          en: 'Heat',
          nl: 'Verwarmen',
        },
      },
      {
        id: 'cool',
        title: {
          en: 'Cool',
          nl: 'Koelen',
        },
      },
      {
        id: 'dry',
        title: {
          en: 'Dry',
          nl: 'Drogen',
        },
      },
      {
        id: 'fan',
        title: {
          en: 'Fan',
          nl: 'Ventilator',
        },
      },
      {
        id: 'auto',
        title: {
          en: 'Automatic',
          nl: 'Automatisch',
        },
      },
    ],
  },
  thermostat_swing_mode: {
    type: 'enum',
    title: {
      en: 'Swing mode',
      nl: 'Schommel modus',
    },
    setable: true,
    values: [
      {
        id: 'off',
        title: {
          en: 'Off',
          nl: 'Uit',
        },
      },
      {
        id: 'vertical',
        title: {
          en: 'Vertical',
          nl: 'Verticaal',
        },
      },
      {
        id: 'horizontal',
        title: {
          en: 'Horizontal',
          nl: 'Horizontaal',
        },
      },
      {
        id: 'both',
        title: {
          en: 'Both',
          nl: 'Beide',
        },
      },
    ],
  },
  thermostat_sleep: {
    type: 'boolean',
    title: {
      en: 'Sleep mode',
      nl: 'Slaapmodus',
    },
    setable: true,
  },
  thermostat_display: {
    type: 'boolean',
    title: {
      en: 'Display',
      nl: 'Display',
    },
    setable: true,
  },
  thermostat_ionizer: {
    type: 'boolean',
    title: {
      en: 'Ionisation',
      nl: 'Ionisatie',
    },
    setable: true,
  },
  thermostat_silent: {
    type: 'boolean',
    title: {
      en: 'Quiet outdoor unit',
      nl: 'Stille buitenunit',
    },
    setable: true,
  },
  thermostat_follow_me: {
    type: 'boolean',
    title: {
      en: 'Follow Me',
      nl: 'Follow Me',
    },
    setable: true,
  },
  thermostat_self_clean: {
    type: 'boolean',
    title: {
      en: 'Self-cleaning',
      nl: 'Zelfreiniging',
    },
    setable: true,
  },
  thermostat_ieco: {
    type: 'boolean',
    title: {
      en: 'iECO / ECOMaster',
      nl: 'iECO / ECOMaster',
    },
    setable: true,
  },
  alarm_filter_local: {
    type: 'boolean',
    title: {
      en: 'Local filter cleaning due',
      nl: 'Lokale filterreiniging nodig',
    },
    setable: false,
  },
  measure_filter_hours: {
    type: 'number',
    title: {en: 'Estimated filter usage', nl: 'Geschatte filtergebruiksduur'},
    setable: false,
    units: {en: 'h', nl: 'h'},
    decimals: 1,
  },
  measure_filter_remaining_hours: {
    type: 'number',
    title: {
      en: 'Estimated hours until cleaning',
      nl: 'Geschatte uren tot reiniging',
    },
    setable: false,
    units: {en: 'h', nl: 'h'},
    decimals: 1,
  },
  measure_filter_life: {
    type: 'number',
    title: {en: 'Remaining filter interval', nl: 'Resterend filterinterval'},
    setable: false,
    units: {en: '%', nl: '%'},
    decimals: 0,
  },
  midea_filter_last_cleaned: {
    type: 'string',
    title: {
      en: 'Last confirmed filter cleaning',
      nl: 'Laatste bevestigde filterreiniging',
    },
    setable: false,
  },
  midea_filter_status: {
    type: 'string',
    title: {en: 'Local filter status', nl: 'Lokale filterstatus'},
    setable: false,
  },
  alarm_filter: {
    type: 'boolean',
    title: {
      en: 'Filter service',
      nl: 'Filteronderhoud',
    },
    setable: false,
  },
  alarm_defrost: {
    type: 'boolean',
    title: {
      en: 'Defrosting',
      nl: 'Ontdooien',
    },
    setable: false,
  },
  measure_operating_hours: {
    type: 'number',
    title: {
      en: 'Operating hours',
      nl: 'Bedrijfsuren',
    },
    units: {
      en: 'h',
      nl: 'h',
    },
    setable: false,
    decimals: 1,
  },
  measure_compressor_frequency: {
    type: 'number',
    title: {
      en: 'Compressor frequency',
      nl: 'Compressorfrequentie',
    },
    units: {
      en: 'Hz',
      nl: 'Hz',
    },
    setable: false,
    decimals: 0,
  },
  measure_fan_speed_indoor: {
    type: 'number',
    title: {
      en: 'Indoor fan speed',
      nl: 'Toerental binnenunit',
    },
    units: {
      en: 'rpm',
      nl: 'rpm',
    },
    setable: false,
    decimals: 0,
  },
  measure_fan_speed_outdoor: {
    type: 'number',
    title: {
      en: 'Outdoor fan speed',
      nl: 'Toerental buitenunit',
    },
    units: {
      en: 'rpm',
      nl: 'rpm',
    },
    setable: false,
    decimals: 0,
  },
  midea_error_description: {
    type: 'string',
    title: {en: 'Status message', nl: 'Statusmelding'},
    setable: false,
  },
  midea_error_code: {
    type: 'number',
    title: {
      en: 'Raw status / error code',
      nl: 'Ruwe status- / storingscode',
    },
    setable: false,
    decimals: 0,
  },
  thermostat_breezeless: {
    type: 'boolean',
    title: {
      en: 'Breezeless',
      nl: 'Windvrij',
    },
    setable: true,
  },
  thermostat_indirect_wind: {
    type: 'boolean',
    title: {
      en: 'Indirect airflow',
      nl: 'Indirecte luchtstroom',
    },
    setable: true,
  },
  thermostat_jet_cool: {
    type: 'boolean',
    title: {
      en: 'JetCool',
      nl: 'JetCool',
    },
    setable: true,
  },
  thermostat_sound: {
    type: 'boolean',
    title: {
      en: 'Sound setting',
      nl: 'Geluidssignaal',
    },
    setable: true,
  },
  thermostat_fahrenheit: {
    type: 'boolean',
    title: {
      en: 'Fahrenheit display',
      nl: 'Fahrenheit-weergave',
    },
    setable: true,
  },
  midea_water_pump_running: {
    type: 'boolean',
    title: {
      en: 'Condensate pump running',
      nl: 'Condenswaterpomp actief',
    },
    setable: false,
  },
  thermostat_vertical_angle: {
    type: 'enum',
    title: {
      en: 'Vertical louver position',
      nl: 'Verticale lamellenpositie',
    },
    setable: true,
    values: [
      {
        id: '0',
        title: {
          en: '0',
          nl: '0',
        },
      },
      {
        id: '1',
        title: {
          en: '1',
          nl: '1',
        },
      },
      {
        id: '25',
        title: {
          en: '25',
          nl: '25',
        },
      },
      {
        id: '50',
        title: {
          en: '50',
          nl: '50',
        },
      },
      {
        id: '75',
        title: {
          en: '75',
          nl: '75',
        },
      },
      {
        id: '100',
        title: {
          en: '100',
          nl: '100',
        },
      },
    ],
  },
  thermostat_horizontal_angle: {
    type: 'enum',
    title: {
      en: 'Horizontal louver position',
      nl: 'Horizontale lamellenpositie',
    },
    setable: true,
    values: [
      {
        id: '0',
        title: {
          en: '0',
          nl: '0',
        },
      },
      {
        id: '1',
        title: {
          en: '1',
          nl: '1',
        },
      },
      {
        id: '25',
        title: {
          en: '25',
          nl: '25',
        },
      },
      {
        id: '50',
        title: {
          en: '50',
          nl: '50',
        },
      },
      {
        id: '75',
        title: {
          en: '75',
          nl: '75',
        },
      },
      {
        id: '100',
        title: {
          en: '100',
          nl: '100',
        },
      },
    ],
  },
  thermostat_power_limit: {
    type: 'enum',
    title: {
      en: 'Power limit',
      nl: 'Vermogensbegrenzing',
    },
    setable: true,
    values: [
      {
        id: '1',
        title: {
          en: '1',
          nl: '1',
        },
      },
      {
        id: '20',
        title: {
          en: '20',
          nl: '20',
        },
      },
      {
        id: '40',
        title: {
          en: '40',
          nl: '40',
        },
      },
      {
        id: '50',
        title: {
          en: '50',
          nl: '50',
        },
      },
      {
        id: '60',
        title: {
          en: '60',
          nl: '60',
        },
      },
      {
        id: '75',
        title: {
          en: '75',
          nl: '75',
        },
      },
      {
        id: '80',
        title: {
          en: '80',
          nl: '80',
        },
      },
      {
        id: '100',
        title: {
          en: '100',
          nl: '100',
        },
      },
    ],
  },
  thermostat_fresh_air_speed: {
    type: 'number',
    title: {
      en: 'Fresh air fan speed',
      nl: 'Verse luchttoevoer',
    },
    units: {
      en: '%',
      nl: '%',
    },
    setable: true,
    min: 0,
    max: 100,
    step: 1,
    decimals: 0,
  },
  midea_target_humidity: {
    type: 'number',
    title: {
      en: 'Target humidity',
      nl: 'Gewenste luchtvochtigheid',
    },
    units: {
      en: '%',
      nl: '%',
    },
    setable: true,
    min: 1,
    max: 100,
    step: 1,
    decimals: 0,
  },
  midea_breeze_control_raw: {
    type: 'number',
    title: {
      en: 'Breeze control (raw)',
      nl: 'Breeze Control (ruw)',
    },
    setable: false,
    decimals: 0,
  },
  midea_airflow_direction_raw: {
    type: 'number',
    title: {
      en: 'Airflow direction (raw)',
      nl: 'Luchtstroomrichting (ruw)',
    },
    setable: false,
    decimals: 0,
  },
  midea_cascade_raw: {
    type: 'number',
    title: {
      en: 'Cascade setting (raw)',
      nl: 'Cascade-instelling (ruw)',
    },
    setable: false,
    decimals: 0,
  },
  measure_powered_hours: {
    type: 'number',
    title: {
      en: 'Powered hours',
      nl: 'Ingeschakelde uren',
    },
    units: {
      en: 'h',
      nl: 'h',
    },
    setable: false,
    decimals: 1,
  },
  measure_cycle_hours: {
    type: 'number',
    title: {
      en: 'Current operating hours',
      nl: 'Bedrijfsuren huidige cyclus',
    },
    units: {
      en: 'h',
      nl: 'h',
    },
    setable: false,
    decimals: 1,
  },
  measure_cycle_energy: {
    type: 'number',
    title: {
      en: 'Current cycle energy',
      nl: 'Energie huidige cyclus',
    },
    units: {
      en: 'kWh',
      nl: 'kWh',
    },
    setable: false,
    decimals: 2,
  },
  measure_compressor_target_frequency: {
    type: 'number',
    title: {
      en: 'Target compressor frequency',
      nl: 'Gewenste compressorfrequentie',
    },
    units: {
      en: 'Hz',
      nl: 'Hz',
    },
    setable: false,
    decimals: 0,
  },
  measure_fan_target_speed: {
    type: 'number',
    title: {
      en: 'Target indoor fan speed',
      nl: 'Gewenst toerental binnenventilator',
    },
    units: {
      en: 'rpm',
      nl: 'rpm',
    },
    setable: false,
    decimals: 0,
  },
  measure_outdoor_unit_power: {
    type: 'number',
    title: {
      en: 'Outdoor unit power',
      nl: 'Vermogen buitenunit',
    },
    units: {
      en: 'W',
      nl: 'W',
    },
    setable: false,
    decimals: 0,
  },
  measure_coil_temperature_indoor: {
    type: 'number',
    title: {
      en: 'Indoor coil temperature',
      nl: 'Temperatuur binnenwarmtewisselaar',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
    decimals: 1,
  },
  measure_coil_temperature_outdoor: {
    type: 'number',
    title: {
      en: 'Outdoor coil temperature',
      nl: 'Temperatuur buitenwarmtewisselaar',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
    decimals: 1,
  },
  measure_discharge_temperature: {
    type: 'number',
    title: {
      en: 'Discharge pipe temperature',
      nl: 'Temperatuur persleiding',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
    decimals: 1,
  },
  measure_diagnostic_vertical_angle: {
    type: 'number',
    title: {
      en: 'Diagnostic vertical angle (raw)',
      nl: 'Diagnostische verticale positie (ruw)',
    },
    setable: false,
    decimals: 0,
  },
  measure_diagnostic_horizontal_angle: {
    type: 'number',
    title: {
      en: 'Diagnostic horizontal angle (raw)',
      nl: 'Diagnostische horizontale positie (ruw)',
    },
    setable: false,
    decimals: 0,
  },
  thermostat_smart_eye: {
    type: 'boolean',
    title: {
      en: 'Smart Eye',
      nl: 'Smart Eye',
    },
    setable: true,
  },
  thermostat_aux_heat: {
    type: 'boolean',
    title: {
      en: 'Auxiliary heat',
      nl: 'Elektrische bijverwarming',
    },
    setable: true,
  },
  thermostat_independent_aux_heat: {
    type: 'boolean',
    title: {
      en: 'Independent auxiliary heat',
      nl: 'Onafhankelijke bijverwarming',
    },
    setable: true,
  },
  thermostat_natural_wind: {
    type: 'boolean',
    title: {
      en: 'Natural wind',
      nl: 'Natuurlijke wind',
    },
    setable: true,
  },
  thermostat_comfort: {
    type: 'boolean',
    title: {
      en: 'Comfort mode',
      nl: 'Comfortmodus',
    },
    setable: true,
  },
  thermostat_internal_dry: {
    type: 'boolean',
    title: {
      en: 'Internal drying',
      nl: 'Interne droogfunctie',
    },
    setable: true,
  },
  thermostat_power_saving: {
    type: 'boolean',
    title: {
      en: 'Power saving',
      nl: 'Energiebesparing',
    },
    setable: true,
  },
  midea_bb_detected: {
    type: 'boolean',
    title: {
      en: 'BB protocol detected',
      nl: 'BB-protocol gedetecteerd',
    },
    setable: false,
  },
  measure_bb_indoor_temperature: {
    type: 'number',
    title: {
      en: 'BB indoor temperature',
      nl: 'BB binnentemperatuur',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
    decimals: 1,
  },
  measure_bb_outdoor_temperature: {
    type: 'number',
    title: {
      en: 'BB outdoor temperature',
      nl: 'BB buitentemperatuur',
    },
    units: {
      en: '°C',
      nl: '°C',
    },
    setable: false,
    decimals: 1,
  },
  measure_bb_humidity: {
    type: 'number',
    title: {
      en: 'BB indoor humidity',
      nl: 'BB luchtvochtigheid',
    },
    units: {
      en: '%',
      nl: '%',
    },
    setable: false,
    decimals: 1,
  },
  measure_bb_compressor_frequency: {
    type: 'number',
    title: {
      en: 'BB compressor frequency',
      nl: 'BB compressorfrequentie',
    },
    units: {
      en: 'Hz',
      nl: 'Hz',
    },
    setable: false,
    decimals: 1,
  },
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
  midea_external_power: {
    type: 'number',
    title: {en: 'External power', nl: 'Extern vermogen'},
    units: {en: 'W', nl: 'W'},
    setable: false,
  },
  midea_external_energy: {
    type: 'number',
    title: {en: 'External energy', nl: 'Externe energie'},
    units: {en: 'kWh', nl: 'kWh'},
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
  measure_compressor_current: {
    type: 'number',
    title: {
      en: 'Compressor current',
      nl: 'Compressorstroom',
    },
    units: {
      en: 'A',
      nl: 'A',
    },
    setable: false,
  },
  measure_compressor_voltage: {
    type: 'number',
    title: {
      en: 'Compressor voltage',
      nl: 'Compressorspanning',
    },
    units: {
      en: 'V',
      nl: 'V',
    },
    setable: false,
  },
};
