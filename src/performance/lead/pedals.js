import { createPedals } from '../../audio.js'
import { batch } from '../../core.js'
import { returnDuration,toneAt } from './tones.js'
import { v,rot } from './rig.js'
import { ease,mix } from './tablature.js'
import { boardZ } from '../../stage-access.js'

// A comfortable stagger, with the right toe a little farther forward.
const stance={L:[.11,-.056],R:[-.118,-.009]}
export const stageHeight=.003

// Take a point on this shoe's actual rubber tread. Using the ankle or the
// end of the toe bone would leave the sole visibly above the switch.
function shoe(skin,b,side){
  const id=side>0?'L':'R',foot=b['Foot'+id],toe=b['Toe'+id]
  const name=(side>0?'左':'右')+'鞋_·_底部防滑槽'
  const mesh=skin.getObjectByName(name)
  const p=mesh.geometry.attributes.position
  const forward=toe.head.clone().sub(foot.head).setY(0).normalize()
  const yaw=Math.atan2(forward.x,forward.z)
  const q=v(),point=v()
  let min=Infinity,vertex
  for(let j=0;j<p.count;j++){
    q.fromBufferAttribute(p,j).sub(foot.head)
    const d=(q.dot(forward)-.143)**2+(q.x*forward.z-q.z*forward.x)**2
    if(d<min){point.copy(q);min=d;vertex=j}
  }
  const home=v(stance[id][0],foot.head.y,stance[id][1])
  return {id,side,yaw,point,home,mesh,vertex}
}

export function pedalboard(skin,b,tones){
  // The whole gesture, plunger and LED share the earlier contact time.
  const events=tones.map(({pressTime,time,...cue})=>({...cue,time:pressTime,toneTime:time}))
  const live={}
  const root=createPedals(0,live)
  root.name='Pedalboard 1'
  root.position.set(0,-stageHeight,boardZ)
  batch(root)
  root.add(live.root)
  root.updateMatrixWorld(true)
  const feet=[shoe(skin,b,-1),shoe(skin,b,1)]
  const switches=live.switches
  for(const pad of switches.values()){
    // Cache undeformed switch tips in the performer's frame. Pressure
    // moves both the shoe and the plunger along the normal of the rack.
    pad.rest=pad.cap.localToWorld(pad.tip.clone())
    pad.normal=v(0,0,1).transformDirection(pad.cap.matrixWorld)
    pad.foot=feet[pad.rest.x>0?1:0]
  }
  function sample(t){
    const {enabled,previous,next}=toneAt(events,t)
    const cue=next&&next.time-t<.5?next:previous&&t-previous.time<returnDuration?previous:null
    const dt=cue?t-cue.time:0
    const pad=cue?switches.get(cue.effect):null
    const side=pad?.foot.side??0
    const phase=(a,b,c,d)=>cue?ease(a,b,dt)*(1-ease(c,d,dt)):0
    const weight=phase(-.5,-.23,.277,returnDuration)
    const stride=phase(-.36,-.103,.137,.387)
    const press=phase(-.043,0,.064,.112)
    const lift=phase(-.418,-.248,.259,.428)
    const settle=phase(-.186,-.043,.112,.235)
    for(const [name,unit] of switches)unit.update(!!enabled[name],pad===unit?press:0)
    const targets=feet.map(foot=>{
      const {home,id,side:s}=foot
      // The generated shoes already turn out in the bind pose.
      const yaw=(s>0?.09:-.14)-foot.yaw
      if(s!==side)return {id,side:s,goal:home,yaw,pitch:0,lift:0}
      const inner=Math.abs(pad.rest.x)<.1
      const aim=mix(yaw,(inner?-.17:.022)*s-foot.yaw,stride)
      // Lift before passing over the near lip. Relax the ankle just as
      // the shoe meets the button, then clear the lip again on the return.
      const pitch=-.115*lift+.109*settle
      const contact=pad.rest.clone().addScaledVector(pad.normal,-pad.travel*press)
      const ankle=contact.clone().sub(foot.point.clone().applyQuaternion(rot(pitch,aim,0,'YXZ')))
      const goal=home.clone().lerp(ankle,stride)
      goal.y=mix(home.y+.103*lift,ankle.y,settle)
      return {id,side:s,goal,yaw:aim,pitch,lift,contact,stride}
    })
    return {cue,dt,previous,next,enabled,side,press,weight,targets}
  }
  return {root,switches,events,feet,sample}
}
