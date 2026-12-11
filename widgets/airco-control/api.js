'use strict';
const service = require('../../lib/widget-service');
const kind = 'control';
const {getWeather} = require('../../lib/widget-weather');
module.exports = {
  async snapshot({homey, body}) {
    const result = await service.snapshot(homey, kind, body?.instance);
    return {
      ...result,
      weather: body?.weather === false ? null : getWeather(homey),
    };
  },
  async selection({homey, body}) {
    return service.setSelection(homey, kind, body?.instance, body?.ids);
  },
  async value({homey, body}) {
    return service.setValue(homey, kind, body);
  },
};
