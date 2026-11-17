import assert from 'node:assert/strict';
import {journalStep} from '../journal-animation.mjs';

const hinges=[{min:.045,max:Math.PI},{min:-Math.PI,max:0},{min:0,max:1}];
for(const {min,max} of hinges){
  for(const [start,target] of [[min,max],[max,min]]){
    let state={position:start,velocity:0},previous=start;
    const first=journalStep(start,0,target,1/60,min,max);
    assert(Math.abs(first.position-start)<Math.abs(target-start)*.01,'A hinge must accelerate gently from rest');
    for(let frame=0;frame<180;frame++){
      state=journalStep(state.position,state.velocity,target,1/60,min,max);
      assert(state.position>=min&&state.position<=max,'Opening must stay within the physical hinge stops');
      assert((state.position-previous)*(target-start)>=0,'A resting hinge must settle without bouncing');
      previous=state.position;
    }
    assert.deepEqual(state,{position:target,velocity:0},'Every hinge must finish precisely at its selected view');
  }

  // Interrupt opening at different points, then reverse again before settling.
  for(const interruptAt of [.03,.15,.4,.8]){
    let state=journalStep(max,0,min,interruptAt,min,max);
    const before={...state};
    state=journalStep(state.position,state.velocity,max,0,min,max);
    assert(Math.abs(state.position-before.position)<1e-12&&Math.abs(state.velocity-before.velocity)<1e-12,'Changing views must retain pose and momentum');
    for(let frame=0;frame<240;frame++){
      const target=frame<18?max:min;
      state=journalStep(state.position,state.velocity,target,1/60,min,max);
      assert(state.position>=min&&state.position<=max&&Number.isFinite(state.velocity),'Rapid reversals must never fold through a physical stop');
    }
    assert.deepEqual(state,{position:min,velocity:0},'Rapid switching must settle on the last requested view');
  }
}

function travel(fps){
  let state={position:3,velocity:0};
  for(let frame=0;frame<fps;frame++)state=journalStep(state.position,state.velocity,15,1/fps);
  return state;
}
const slow=travel(30),fast=travel(120);
assert(Math.abs(slow.position-fast.position)<1e-10&&Math.abs(slow.velocity-fast.velocity)<1e-10,'Journal camera timing must agree across display refresh rates');
console.log('Journal hinges ease from rest, settle exactly, respect physical stops through rapid reversals, and keep camera timing consistent at 30/120 fps.');
