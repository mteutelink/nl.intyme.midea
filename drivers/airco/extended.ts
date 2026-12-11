// Compatibility facade: keep existing device, driver and Flow imports stable.
export {
  EXTENDED_WRITABLE,
  EXTENDED_ALARMS,
  EXTENDED_VALUE_CONTROLS,
  EXTENDED_BOOLEAN_CONTROLS,
  Reading,
  Task,
  stateProfile,
  validReading,
  energyFormat,
  propertyBoolean,
  PROFILE_OBSERVED_CONTROLS,
  extendedOptions,
} from './capabilities/extended-model';
export {
  errorDescription,
  basicExtendedReadings,
  extendedTasks,
} from './telemetry/readings';
export {
  writeExtended,
  sendFollowMeTemperature,
} from './control/extended-controls';
export {resetFilter} from './maintenance/filter-reset';
