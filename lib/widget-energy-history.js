'use strict';
const {localDay}=require('./widget-energy');
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const STORE='mideaWidgetEnergyHistoryV1';
// Keep separate native and integrated totals; select one source per day.
function observe(previous,id,value,now,zone,format,maxGap=900000){
  if(!finite(value)||!Number.isFinite(now)||!['measure_power','meter_power'].includes(id))return null;
  const day=localDay(now,zone);
  const old=previous?.zone===zone&&previous?.format===format?previous:{zone,format,days:{},last:{}};
  const days={...old.days},last={...old.last},prior=last[id];
  if(prior&&now<=prior.time)return null;
  last[id]={time:now,value,day};
  if(prior&&prior.day===day){
    const elapsed=now-prior.time;
    const native=id==='meter_power';
    const valid=native?value>=prior.value:elapsed<=maxGap;
    if(valid){
      const entry={...days[day]};
      const key=native?'native':'estimated';
      const delta=native?value-prior.value:(value+prior.value)/2*elapsed/3600000000;
      entry[key]=(entry[key]||0)+delta;
      entry[key+'Samples']=(entry[key+'Samples']||0)+1;
      entry[key+'Start']=entry[key+'Start']||prior.time;
      entry[key+'End']=now;
      days[day]=entry;
    }
  }
  for(const key of Object.keys(days).sort().slice(0,Math.max(0,Object.keys(days).length-400)))delete days[key];
  return {zone,format,days,last};
}
function readings(state,now,zone){
  if(!state||state.zone!==zone)return [];
  const today=localDay(now,zone);
  return Object.entries(state.days||{}).filter(([day])=>day<=today).sort(([a],[b])=>a.localeCompare(b)).flatMap(([day,d])=>{
    const source=d.nativeSamples?'native':d.estimatedSamples?'estimated':null;
    return source&&finite(d[source])?[{day,kwh:d[source],source,partial:true,startedAt:d[source+'Start'],lastAt:d[source+'End']}]:[];
  });
}
module.exports={STORE,observe,readings};
