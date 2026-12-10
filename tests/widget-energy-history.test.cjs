'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {observe,readings}=require('../lib/widget-energy-history');
test('power integration, native preference, and gap exclusion',()=>{
 const t=Date.parse('2026-12-10T10:00:00Z'),z='Europe/Amsterdam';
 let s=observe(null,'measure_power',227,t,z,'auto');
 s=observe(s,'measure_power',227,t+600000,z,'auto');
 assert.ok(Math.abs(readings(s,t+600000,z)[0].kwh-227/6000)<1e-9);
 s=observe(s,'measure_power',227,t+3600000,z,'auto');
 assert.ok(Math.abs(readings(s,t+3600000,z)[0].kwh-227/6000)<1e-9);
 s=observe(s,'meter_power',10,t+3600001,z,'auto');
 s=observe(s,'meter_power',10.2,t+4200000,z,'auto');
 assert.equal(readings(s,t+4200000,z)[0].source,'native');
 assert.ok(Math.abs(readings(s,t+4200000,z)[0].kwh-.2)<1e-9);
});
