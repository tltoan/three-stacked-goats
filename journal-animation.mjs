import {slideStep} from './refill/motion.mjs?v=6';

// Use the refill camera's gentle, critically damped motion for every journal
// hinge and camera axis. Bounds keep physical hinges from crossing their stops
// when a view is changed before the previous movement has finished.
export function journalStep(position,velocity,target,seconds,min=-Infinity,max=Infinity){
  const next=slideStep(position,velocity,target,seconds);
  if(next.position<min)return {position:min,velocity:0};
  if(next.position>max)return {position:max,velocity:0};
  if(Math.abs(next.position-target)<.0005&&Math.abs(next.velocity)<.002)return {position:target,velocity:0};
  return next;
}
