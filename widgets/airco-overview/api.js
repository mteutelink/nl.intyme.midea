'use strict';
const service = require('../../lib/widget-service');
const kind = 'overview';
module.exports = {
  async snapshot({homey, body}) {
    return service.snapshot(homey, kind, body?.instance);
  },
  async selection({homey, body}) {
    return service.setSelection(homey, kind, body?.instance, body?.ids);
  },
  async value({homey, body}) {
    return service.setValue(homey, kind, body);
  },
};
