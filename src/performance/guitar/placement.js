import {call,bar} from '../ano/clock.js'
import {pans} from './settings.js'

// The isolated lead in song two starts down the middle. It only moves
// across when the other guitar takes up the left side of the mix.
const moves=[[call,0],[bar(4),.05],[bar(10),.50],[bar(50),.57]]
export function place(param,role,p,time,cursor,speed){
  const stage=role==='lead'&&p?.panMode!=='manual'
  let value=p?p.pan/100:pans[role]
  param.cancelScheduledValues(time)
  if(stage){
    for(const [at,pan] of moves)if(at<=cursor)value=pan
  }
  param.setTargetAtTime(value,time,.009)
  if(stage){
    for(const [at,pan] of moves)if(at>cursor)param.setTargetAtTime(pan,time+(at-cursor)/speed,.035)
  }
}
