import { beat, duration, sectionList } from '../score.js'
import { changeover, cue as liveCue, hold } from '../ano/clock.js'
import { stance } from '../ano/stance.js'
import { pickingArm } from './picking.js'
import { leadGaze } from './gaze.js'
import { clamp, ease, mix, planLead } from './tablature.js'
import { rot, v } from './rig.js'
import { fretHand } from './fretting.js'

// Pose from absolute song time. The count-in, cut-offs and held last note
// have their own movement; a seek to the solo needs no earlier simulation.
const rad=Math.PI/180
const feel={count:.27,riff:.82,verse:.46,lift:.67,hook:.96,solo:1,bridge:.53,out:.9,end:.76}
const mixAt=t=>{
  const j=Math.max(0,sectionList.findLastIndex(s=>s.start<=t))
  const s=sectionList[j],prev=sectionList[Math.max(0,j-1)]
  return mix(feel[prev.kind],feel[s.kind],ease(s.start,s.start+.55,t))
}
const windowAt=(t,s,fade)=>ease(s.start-fade,s.start+fade,t)*ease(s.end+fade,s.end-fade,t)
function blink(t){
  const n=Math.floor(t/4.7),at=4.7*n+.8+1.46*(1+Math.sin(n*17.43+.4))
  const a=t-at
  return ease(-.065,-.006,a)*ease(.114,.013,a)
}
// Both camera views evaluate the same braces, fingering and cues against one
// fitted playing skeleton, so the pose is solved once per frame.
export function playFittedLead(rig,track,board,direction){
  const {b,local,expression,legs}=rig
  const picking=pickingArm(rig),part=direction?.plan(picking.span2)??planLead(track,picking.span2)
  const soloSection=sectionList.find(s=>s.kind==='solo')
  const gazeAt=direction?.gaze??leadGaze(part.notes,board)
  const fullSet=track.at(-1)?.song===2

  function sample(t,singer,visitor){
    const f=part.sample(t)
    const pedal=board.sample(t)
    const shift=direction?.transfer?.(pedal)??pedal.weight
    const move=direction?.motion(t)??(fullSet&&t>=changeover?stance(t,pedal):null)
    if(move)f.section=move.section
    const {fold=0,yaw:twist=0,bank=0,drag=0}=move??{}
    const phi=move?.phase??t*Math.PI/beat
    const finish=move?.settle??ease(219.22,220,t),fade=1-ease(219.93,duration-.85,t)
    const strength=move?.strength??mixAt(t)*fade
    const solo=move?.solo??windowAt(t,soloSection,.52),bend=f.lift
    const push=.5+.5*Math.cos(phi-.46)
    const nod=.5+.5*Math.cos(2*phi-.65)
    const pulse=strength*(.63*push+.24*nod+.13*f.accent)
    const breathe=Math.sin(t*2.46)
    // Settle over the rear foot and transfer weight before lifting a shoe.
    // Keep the beat in the shoulders instead of squatting on every attack.
    const balance=.01+strength*(.006*Math.sin(phi*.125-.6)+.002*Math.sin(phi*.25+.4))
    const sway=mix(balance,-.073*pedal.side,shift)+(move?.sway??0)
    const rock=.62*strength*Math.sin(.25*phi-.25)
    const dive=strength*(.5+.5*Math.sin(.125*phi-.37))
    const crouch=.006+.002*pulse+.002*solo+.0015*dive+.002*shift+(move?.lower??0)
    const floorError=[]
    local('Root')
    b.Hips.bone.position.copy(b.Hips.original).add(v(sway,-crouch,-.024-.004*dive+.013*shift+(move?.forward??0)))
    local('Hips',.015-.005*pulse+.19*fold,-.035+.018*rock+.24*twist,-sway*.38+.19*bank)
    local('Spine',.048+.023*dive+.023*solo+.03*shift+.36*fold,.057+.022*rock+.32*twist,-.017*rock+.36*bank)
    local('Chest',.048+.014*pulse+.023*solo+.3*fold,.036+.02*solo+.29*twist,-.022+.017*rock+.3*bank)
    local('UpperChest',.019+.008*breathe+.011*pulse+.15*fold,-.018-.025*rock+.15*twist,.014*rock+.15*bank)
    // Clear the shoulders as the chin drops. The ends lag behind the
    // roots without changing any lock's shape or resting orientation.
    const trail=move?.solo?solo*(.22*fold+.36*move.head+.038):0
    // Set the right shoe back before descending, then plant it to stand up.
    if(move?.step){
      const foot=pedal.targets.find(p=>p.id==='R'),w=move.step
      foot.lift=4*w*(1-w)
      foot.goal=foot.goal.clone().add(v(.026*w,.042*foot.lift,-.104*w))
    }
    for(const {id:s,side,goal,yaw,pitch,lift} of pedal.targets){
      floorError.push(legs(s,side,goal,yaw,pitch,move?.sit??0))
      local('Clavicle'+s,-.016,.027*side,side*(.026+.021*pulse))
      if(move?.glass)rig.shoulders(s,move.glass)
      const skirt=.046*strength*Math.sin(.5*phi-.46)
      // The front panel inherits the thigh. Relax its counter-rotation as
      // that knee comes forward so the pleats travel with the trouser leg.
      const kneel=(move?.sit??0)+(move?.down??0)
      const hem=side<0?.304-.122*solo:.078
      local('SkirtFront'+s,mix(hem,.14,lift)+skirt*.34,0,-side*.035)
      local('SkirtSide'+s,.016,0,-side*.065+skirt+(side<0?.094-.054*solo-.05*lift:0))
      local('SkirtBack'+s,-.042+skirt*.45,0,-side*.043)
      if(direction)rig.drape(s,side,kneel)
      // The front lock falls over the strap on the left shoulder.
      for(let j=1;j<=2;j++){
        const strap=s==='L'?(j===1?.182+.018*(move?.solo??0):-.011):0
        local('SideLock0'+j+s,-.012-.054*pulse-strap-.32*fold-.61*drag,.041*rock-.2*twist,-side*(.022+.022*dive))
      }
      for(const type of ['HairOuter','HairInner']){
        // The fretting sleeve reaches further back than the picking sleeve.
        // Drape the first section behind it, then let the ends hang down.
        // The lift of the chin draws the upper locks over the shoulders.
        const drape=(type==='HairOuter'?(s==='L'?.251:.111):(s==='L'?.177:.103))+.06*(visitor?.head??0)+trail
        for(let j=1;j<=3;j++){
          const drag=strength*Math.sin(.5*phi-.43*j+.32*side)
          const back=s==='R'&&type==='HairInner'&&j===2?.07:0
          const clear=drape*(j===1?1:j===2?-.76:-.24)+back
          local(type+'0'+j+s,clear-.016-.054*dive-drag*.031-fold*(j===1?.23:.17),.025*rock-.18*twist,
            -.045*drag+side*(type==='HairOuter'?.052:.021))
        }
      }
    }
    for(let j=1;j<=3;j++){
      const lift=trail*(j===1?1:j===2?-.38:-.62)
      local('HairBack0'+j,lift-.026-.028*dive-.21*fold-.38*drag,.016*rock-.26*twist,-.044*strength*Math.sin(.5*phi-.63*j))
    }

    // The guitar and both hand targets share one rigid frame. Lift the
    // neck into the solo and rock it back down during the release.
    const rotation=rot(-.064-.045*dive,-.076+.035*rock-.05*solo,
      (-68+2.2*rock+.48*push*strength+7.8*solo+1.45*bend+1.65*f.neck-2.7*finish)*rad,'YXZ').multiply(rot(0,-.055,0))
    if(move)rotation.premultiply(rot(.94*fold,twist,bank+rad*move.tilt,'YXZ'))
    const support=direction?.hang?.(move,rotation)
    const shoulder=move?.read?rotation.clone().multiply(rot(0,.30*move.read,-.362*move.read,'ZXY')):rotation
    if(move?.read)rotation.multiply(rot(0,-.365*move.read,0))
    const {origin,tip,turn,wrist,right,errorR}=picking.play(rotation,f.pick,support??shoulder)
    const point=(x,y,z)=>v(x,y,z).applyQuaternion(rotation).add(origin)
    const vector=(x,y,z)=>v(x,y,z).applyQuaternion(rotation)
    const gaze=gazeAt(f,point,b.UpperChest,singer,visitor,move?.watch)
    const {pitch,yaw,relax}=gaze
    local('Neck',.28*pitch,.36*yaw,0)
    const head=local('Head',.72*pitch+.022*pulse-.034*bend+.009*breathe+(move?.head??0),
      .64*yaw+.015*rock,-.026-.035*(1-relax)+.023*rock+.033*bend)
    if(visitor?.eyes){
      // Aim from the posed eye line. As the neck catches up, the irises
      // travel back toward centre while the gaze stays on the visitor.
      const d=visitor.target.clone().sub(head.p).applyQuaternion(head.q.clone().invert()).sub(v(0,.055,.077))
      gaze.x=mix(gaze.x,clamp(2.75*Math.atan2(d.x,d.z),-.94,.94),visitor.eyes)
      gaze.y=mix(gaze.y,clamp(2.9*Math.atan2(-d.y,Math.hypot(d.x,d.z)),-.9,.96),visitor.eyes)
    }
    const eyes=!direction&&move&&t<liveCue(16.5)?
      Math.max(hold(t,liveCue(5.13),liveCue(5.32),liveCue(5.79),liveCue(6.12)),
        hold(t,liveCue(15.72),liveCue(15.84),liveCue(15.94),liveCue(16.08))):blink(t)*(1-(gaze.attentive??0))
    const slope=-v(0,0,1).applyQuaternion(head.q).y/v(0,1,0).applyQuaternion(head.q).y
    expression({'Blink.L':eyes,'Blink.R':eyes,
      LipLevel:clamp(1-slope/.26),LipTuck:clamp((slope-.26)/.61),
      'Look.L':Math.max(0,gaze.x),'Look.R':Math.max(0,-gaze.x),
      LookDown:Math.max(0,gaze.y),LookUp:Math.max(0,-gaze.y),...direction?.expression?.(t,eyes)})
    const fretting=fretHand({...f,origin,rotation},rig,point,vector)
    direction?.hand(f,fretting,rig,origin,rotation)

    return {...f,move,origin,rotation,tip,turn,...fretting,right,wrist,
      errorR,floorError,pedal,solo,strength,pulse,rock,sway,dive,bendAmount:bend,gaze}
  }
  return {sample,rig,board,notes:part.notes}
}
