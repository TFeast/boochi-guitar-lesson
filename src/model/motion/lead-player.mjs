// Solve the lesson score on its reference skeleton, then retarget its
// exact fingertip, pick and guitar positions onto the dressed figure.
import { Bone, Group, Vector3, BufferGeometry, Float32BufferAttribute } from 'three'
import bind from './lead-bind.json' with {type:'json'}
import { bodyRig } from '../../performance/lead/rig.js'
import { pedalboard } from '../../performance/lead/pedals.js'
import { playFittedLead } from '../../performance/lead/pose.js'
import { blackCustom } from '../../performance/lead/instrument.js'
import { beat } from '../../performance/score.js'
import { arm, bandArm, hang, leadBody } from './retarget.mjs'
import { world } from './kinematics.mjs'
import { leadHarness, bindStrapHair } from './harness.mjs'
import { bindContact } from './contact.mjs'
import { bindSleeves, skinning } from './sleeves.mjs'
import { bindElbows } from './elbow.mjs'
import {liveHands} from '../../performance/lead/live-hands.js'

function reference(arrangement,figure) {
  const root=new Group(), names=new Map()
  for (const [name,parent,position,quaternion,tail] of bind.bones) {
    const bone=new Bone()
    bone.name=name; bone.position.fromArray(position); bone.quaternion.fromArray(quaternion)
    bone.userData.tail=tail
    ;(names.get(parent)??root).add(bone)
    names.set(name,bone)
  }
  const rig=bodyRig(root)
  for (const [name,position,head,length] of bind.fitted) {
    const j=rig.b[name]
    j.bone.position.fromArray(position); j.original.fromArray(position)
    j.head.fromArray(head); j.length=length
  }
  for (const [name,point] of bind.soles) {
    const sole=new Group(); sole.name=name
    sole.geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(point,3))
    root.add(sole)
  }
  const faces=[]
  figure.traverse(m=>{if(m.morphTargetDictionary)faces.push(m)})
  rig.expression=values=>{
    for(const m of faces)for(const [name,amount] of Object.entries(values)){
      const i=m.morphTargetDictionary[name]
      if(i!==undefined)m.morphTargetInfluences[i]=amount
    }
  }
  const board=pedalboard(root,rig.b,arrangement.score.pedals)
  return playFittedLead(rig,arrangement.leadPart,board)
}

export function createLeadPlayer(figure,arrangement,parent) {
  const actor=figure.userData.actor
  if(!actor?.rig?.handRails?.length)throw Error('Expected a baked v4 lead figure with finger rails')
  const {rig,d}=actor,source=reference(arrangement,figure),b=source.rig.b
  const mount=new Group(),body={UpperArmL:{p:new Vector3()},Hips:{p:new Vector3()}}
  parent.add(figure,mount,source.board.root)
  const gear=blackCustom(mount,body,leadHarness(rig,d,mount))
  const rest=rig.bones.map(j=>[j.position.clone(),j.quaternion.clone()])
  const guides=rig.bones.filter(j=>j.name.includes('_half')).map(j=>[j,rig.names[j.name.replace('_half','')]])
  const hair=rig.bones.filter(j=>j.name.startsWith('hair_'))
  const skin=skinning(actor),updateSleeves=bindSleeves(actor,skin),contact=bindContact(actor,figure)
  const settleElbows=bindElbows(actor,skin)
  const settleHair=bindStrapHair(actor,skin,gear.strap.strap)
  const hands=liveHands(figure,parent,b)
  // The six skirt bones on this costume are already thigh children. Their
  // delayed weights are baked; the post-skin back-of-guitar field moves
  // the skirt, undershorts and actual thigh together under deep flexion.
  function sample(time,singer) {
    for(let i=0;i<rig.bones.length;i++){
      rig.bones[i].position.copy(rest[i][0]);rig.bones[i].quaternion.copy(rest[i][1])
    }
    const f=source.sample(time,singer)
    leadBody(rig,d,b,f)
    const shoulders={L:bandArm(b,'L'),R:bandArm(b,'R')}
    const L=f.pressing.map(p=>p.pressure).concat(.4),R=[1,0,0,0,1]
    const fit=hang(rig,d,shoulders,f.origin,f.rotation,true)
    const contacts=[...arm(rig,'R',fit.arms.R,fit.wrist,R,fit),
                    ...arm(rig,'L',fit.arms.L,fit.fretWrist,L,fit)]
    for(const [guide,joint] of guides){
      guide.position.copy(joint.position); guide.quaternion.identity().slerp(joint.quaternion,.5)
    }
    for(const bone of hair){
      const i=Number(bone.name.split('_').at(-1))||1
      bone.rotation.x=.015*Math.sin(.52*Math.PI*time/beat-i*.38)-.16*(f.move?.fold??0)-.23*(f.move?.drag??0)
    }
    mount.scale.setScalar(fit.scale)
    body.UpperArmL.p.copy(world(rig.names.upper_armL).pos).divideScalar(fit.scale)
    body.Hips.p.copy(world(rig.names.pelvis).pos).divideScalar(fit.scale)
    gear.update({...f,rotation:fit.rotation,origin:fit.origin.clone().divideScalar(fit.scale)})
    parent.updateWorldMatrix(true,true)
    updateSleeves()
    settleElbows()
    settleHair()
    contact.dress({instrument:gear.guitar,role:'lead'})
    hands.update()
    return {...f,origin:fit.origin,rotation:fit.rotation,scale:fit.scale,contacts,instrument:gear.guitar}
  }
  return {sample,hands,dispose:hands.restore}
}
