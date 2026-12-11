'use strict';
const service = require('../../lib/widget-service');
const kind = 'maintenance';
module.exports = {
  async snapshot({homey, body}) {
    return service.snapshot(homey, kind, body?.instance);
  },
  async selection({homey, body}) {
    return service.setSelection(homey, kind, body?.instance, body?.ids);
  },
  async confirmCleaning({homey, body}) {
    return service.localFilterAction(homey, kind, body, 'cleaned');
  },
  async filterInterval({homey, body}) {
    return service.localFilterAction(homey, kind, body, 'interval');
  },
  async rescan({homey, body}) {
    return service.rescan(homey, kind, body);
  },
};
