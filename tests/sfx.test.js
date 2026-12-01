'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');

function boot({supported=true, storage=new Map()}={}) {
  const voices=[], gains=[];
  let count=0;
  const node=()=>({connect(){},disconnect(){}});
  class AudioContext {
    constructor(){count++;this.currentTime=0;this.destination=node();}
    createGain(){
      const gain={value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
      gains.push(gain);
      return {...node(),gain};
    }
    createOscillator(){
      const notes=[];
      const voice={...node(),notes,frequency:{setValueAtTime(hz){notes.push(hz);}},
        start(t){this.startTime=t;},stop(t){this.stopTime=t;}};
      voices.push(voice);
      return voice;
    }
  }
  const ctx=vm.createContext({AudioContext:supported?AudioContext:undefined,localStorage:{
    getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
  }});
  vm.runInContext(source('sfx.js'),ctx);
  return {sfx:ctx.StageSfx,voices,gains,count:()=>count};
}

test('首次操作才建立音源；關閉立即靜音且重開頁面保留設定',()=>{
  const storage=new Map(), {sfx,voices,gains,count}=boot({storage});
  sfx.play('click'); assert.equal(count(),0);
  sfx.unlock();sfx.unlock();assert.equal(count(),1);
  sfx.play('hit');assert.equal(voices.length,1);
  sfx.setEnabled(false);assert.equal(gains[0].value,0);
  sfx.play('hit');assert.equal(voices.length,1);
  const next=boot({storage});next.sfx.unlock();assert.equal(next.count(),0);
  next.sfx.setEnabled(true);next.sfx.unlock();next.sfx.play('click');
  assert.equal(next.voices.length,1);
});
test('沒有 Web Audio 或無法存取 localStorage 仍可操作',()=>{
  const storage={get(){throw Error();},set(){throw Error();}};
  const {sfx,voices}=boot({supported:false,storage});
  sfx.unlock();sfx.play('finish');sfx.setEnabled(false);assert.equal(voices.length,0);
});
test('九種音效皆能合成並在 0.05～0.6 秒結束',()=>{
  const {sfx,voices}=boot();sfx.unlock();
  for(const name of ['click','hit','miss','combo','tick','finish','clear','bossHit','bossDefeat']){
    const before=voices.length;sfx.play(name);assert.equal(voices.length,before+1,name);
    const v=voices.at(-1);assert.ok(v.stopTime-v.startTime>=.05 && v.stopTime-v.startTime<=.6,name);
  }
});
test('連擊音高上升，失誤後重置，最後三秒各滴一次',()=>{
  const {sfx,voices}=boot();sfx.unlock();
  sfx.feedback(1,false);sfx.feedback(1,false);sfx.feedback(1,false);
  assert.ok(voices[2].notes[0]>voices[1].notes[0]);
  sfx.feedback(0,true);sfx.feedback(1,false);
  assert.equal(voices[4].notes[0],voices[0].notes[0]);
  for(const t of [4,3,2.9,2,1.8,1,.5,0])sfx.countdown(t);
  assert.equal(voices.length,8);
});
test('所有操作模式與八種打工都有手勢路徑及操作提示',()=>{
  const {sfx}=boot(),data=vm.runInNewContext(source('gameData.js')+'\nStageData');
  for(const key of [...Object.keys(data.rules.targets),...data.rules.jobIds]){
    const [hint,points,gesture]=sfx.demos[key];assert.ok(hint.length && points.length,key);
    assert.ok(['tap','drag','wait'].includes(gesture),key);
  }
  assert.equal(sfx.modeKey({mode:'seed/order'}),sfx.modeKey({mode:'vine/order'}));
  assert.equal(sfx.modeKey({mode:'job/job',job:'M-8'}),'M-8');
});
