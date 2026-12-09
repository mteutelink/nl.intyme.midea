const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const lib = require('midea-msmarthome-ac-euosk105');
const ext = require('../.homeybuild/drivers/airco/extended');
const caps = reported => lib.DeviceCapabilities.fromSnapshot({version:1,reported,raw:[]});
function mocked(overrides) {
  const mod={exports:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../.homeybuild/drivers/airco/extended'),'utf8'),{
    module:mod,exports:mod.exports,require:()=>({...lib,...overrides}),Error,
  });
  return mod.exports;
}
test('missing fields and unknown support do not create optional controls',()=>{
  const state={toStateSnapshot:()=>({displayOn:false,sleepMode:false,anionMode:true,statusCode:0})};
  assert.deepEqual(ext.basicExtendedReadings(state,caps({}),{}),[['midea_error_code',0]]);
  assert.deepEqual(ext.basicExtendedReadings(state,caps({lightControl:true}),{midea_sleep_control:true}),
    [['thermostat_sleep',false],['thermostat_display',false],['midea_error_code',0]]);
  assert.equal(ext.extendedTasks({},caps({}),{}).length,0);
});
test('energy scaling and telemetry require explicit configuration',()=>{
  assert.equal(ext.energyFormat({}),undefined);
  assert.equal(ext.energyFormat({midea_energy_format:'binary100'}),'binary100');
  assert.equal(ext.extendedTasks({},caps({energyStats:true}),{}).length,0);
  assert.deepEqual(ext.extendedTasks({},caps({energyStats:true}),{midea_energy_format:'bcd',midea_telemetry_hours:true}).map(t=>t.key),['energy','telemetry.0']);
});
test('display setter avoids redundant toggles and verifies actual readback',async()=>{
  let toggles=0;
  const e=mocked({
    GetStateCommand:class {async execute(){return {toStateSnapshot:()=>({displayOn:false})}}},
    ToggleDisplayCommand:class {async execute(){toggles++;return {toStateSnapshot:()=>({displayOn:true})}}},
  });
  await e.writeExtended({},caps({lightControl:true}),{},'thermostat_display',false);
  assert.equal(toggles,0);
  const reading=await e.writeExtended({},caps({lightControl:true}),{},'thermostat_display',true);
  assert.equal(reading[1],true); assert.equal(toggles,1);
  await assert.rejects(e.writeExtended({},caps({}),{},'thermostat_display',true),/support/);
});
test('iECO uses confirmed generation, not a guessed value',async()=>{
  let requested;
  const e=mocked({
    GetPropertiesCommand:class {async execute(){const m=new Map([[lib.PROPERTY_ID.IECO,{number:3,enabled:false}]]);m.errors=new Map();return m}},
    SetPropertiesCommand:class {constructor(device,props){requested=props.get(lib.PROPERTY_ID.IECO)} async execute(){return new Map([[lib.PROPERTY_ID.IECO,{number:3,enabled:true}]])}},
  });
  const result=await e.writeExtended({},caps({iEcoMode:true}),{},'thermostat_ieco',true);
  assert.equal(requested.number,3); assert.equal(requested.enabled,true); assert.equal(result[1],true);
});
test('filter reset refuses an unconfirmed profile or capability',async()=>{
  await assert.rejects(ext.resetFilter({},caps({filterReminder:true}),{}),/explicit/);
  await assert.rejects(ext.resetFilter({},caps({}),{midea_filter_reset:true}),/confirmed/);
});
test('manifest contains all custom capabilities and generated Flow cards',()=>{
  const manifest=require('../app.json');
  for(const id of [...ext.EXTENDED_BOOLEAN_CONTROLS,...ext.EXTENDED_ALARMS]) {
    assert(manifest.capabilities[id]);
    assert(manifest.flow.conditions.some(c=>c.id===id+'_is_true'));
    assert(manifest.flow.triggers.some(c=>c.id===id+'_true'));
  }
  for(const id of ext.EXTENDED_BOOLEAN_CONTROLS) assert(manifest.flow.actions.some(c=>c.id===id+'_set_true'));
  for(const id of ext.EXTENDED_VALUE_CONTROLS) assert(manifest.flow.actions.some(c=>c.id===id+'_set'));
});

test('automatic feature manager probes reads with throttling and backs off failures',()=>{
  const {FeatureManager}=require('../.homeybuild/drivers/airco/feature-manager');
  const manager=new FeatureManager();
  const first=manager.next({},caps({}),{},1000);
  assert(first.key.startsWith('telemetry.'));
  manager.record(first.key,null,1000);
  assert.equal(manager.next({},caps({}),{},2000),undefined);
  assert.notEqual(manager.next({},caps({}),{},31000).key,first.key);
  assert.equal(manager.snapshot()[first.key].status,'unknown');
  manager.record(first.key,[['measure_operating_hours',12]],32000);
  manager.record(first.key,null,33000);
  assert.equal(manager.snapshot()[first.key].status,'confirmed');
  assert.equal(new FeatureManager().next({},caps({}),{midea_auto_telemetry:false},1000),undefined);
});
test('only advertised properties are queried, raw read-only properties cannot be written',async()=>{
  const tasks=ext.extendedTasks({},caps({breezeless:true,jetCool:false,breezeControl:true}),{});
  assert.deepEqual(tasks.map(t=>t.key),['thermostat_breezeless','midea_breeze_control_raw']);
  await assert.rejects(ext.writeExtended({},caps({breezeControl:true}),{},'midea_breeze_control_raw',1),/not confirmed/);
  await assert.rejects(ext.writeExtended({},caps({rateSelect2Level:true}),{},'thermostat_power_limit','20'),/Unsupported power limit/);
  assert.deepEqual(ext.extendedOptions('thermostat_power_limit',caps({rateSelect2Level:true})).values.map(v=>v.id),['50','75','100']);
});
