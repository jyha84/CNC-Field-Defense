// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const {Game,pointAt}=require('../web/engine.js');
const {create}=require('../web/map.js');
const pack=require('../terrain-pack.json').themes.jungle;
const fresh=()=>new Game(create(248,pack));

const regular=fresh(),fast=fresh();
regular.startWave();fast.startWave();fast.speed=2;
for(let i=0;i<300;i++){
 regular.update(.025);regular.update(.025);fast.update(.025);
}
const state=g=>[g.wave,g.time,g.kills,g.credits,g.lives,g.enemies.map(e=>[e.type,e.d,e.hp])];
assert.deepEqual(state(fast),state(regular));
const base=fresh();base.lives=19;
assert(base.repair());assert.equal(base.lives,20);
assert.match(base.events.at(-1).text,/\+1$/);
assert(!base.repair());assert.equal(base.credits,1280);

// Fast moving ground targets would cross the old blast radius before impact.
const salvo=fresh();salvo.towers=[];salvo.phase='wave';salvo.wave=5;
salvo.spawn({type:'bike'});const unit=salvo.enemies[0];
unit.d=70;Object.assign(unit,pointAt(unit.path,70));
salvo.addTower('mtnk',unit.x+10,unit.y+120,true);
const hp=unit.hp;
for(let i=0;i<50;i++)salvo.update(.02);
assert(unit.hp<hp);
console.log('PASS two-speed simulation, repair cap and intercept');
