// Interpolating two positions across a tightly bent knuckle cuts through
// the joint and flattens the finger. Sample the rotation instead. The skin
// only blends neighbouring points on that arc, with rigid shafts in between.
const steps=6

export function bindKnuckles({bones,meshes}){
  const {joints,weights}=meshes.find(m=>m.name.startsWith('左手臂'))
  const arcs=new Map()
  bones.forEach((joint,id)=>{
    if(joint.group!=='fingers'||!joint.name.endsWith('.L'))return
    // Keep neighbouring fingers independent at the shared palm webs.
    if(joint.name.endsWith('.01.L')&&!joint.name.startsWith('Thumb')){
      if(joint.name==='Index.01.L')bones.push({...joint,name:joint.name+'Pad',group:'knuckle'})
      return
    }
    const chain=[joint.parent]
    for(let k=1;k<steps;k++){
      chain.push(bones.length)
      bones.push({...joint,name:joint.name+'Arc'+k,group:'knuckle'})
    }
    chain.push(id)
    arcs.set(id,chain)
  })
  for(let i=0;i<joints.length;i+=4){
    if(!weights[i+1])continue
    // Weights are packed in descending order, independent of ancestry.
    const a=joints[i],b=joints[i+1]
    const child=bones[a].parent===b?i:i+1
    const arc=arcs.get(joints[child])
    if(!arc||arc[0]!==joints[child===i?i+1:i])continue
    const sum=weights[i]+weights[i+1],t=steps*weights[child]/sum
    const k=Math.min(steps-1,Math.floor(t))
    joints[i]=arc[k]
    joints[i+1]=arc[k+1]
    weights[i+1]=Math.round(sum*(t-k))
    weights[i]=sum-weights[i+1]
  }
}

export function knucklePose(bones){
  // A palm-oriented guide carries the inner index crease along the bend.
  // Its displacement is zero in bind pose. Track the change in the palm's
  // forward axis so a sideways stretch of the finger also moves the pad.
  const pad=bones.Index01LPad?.bone,index=bones.Index01L
  const forward=pad&&pad.position.clone().set(0,1,0)
  const axis=pad&&forward.clone().applyQuaternion(index.rest.clone().invert())
  if(pad)pad.quaternion.copy(index.rest)
  const turns=new Map()
  for(const child of Object.values(bones)){
    if(!bones[child.name+'Arc1'])continue
    const arc=[]
    for(let k=1;k<steps;k++)arc.push(bones[child.name+'Arc'+k].bone.quaternion)
    turns.set(child,arc)
  }
  return child=>{
    if(pad&&child===index){
      pad.position.copy(axis).applyQuaternion(child.bone.quaternion).sub(forward)
        .multiplyScalar(child.length).add(child.bone.position)
    }
    const arc=turns.get(child)
    if(!arc)return
    for(let k=0;k<arc.length;k++){
      arc[k].copy(child.rest).slerp(child.bone.quaternion,(k+1)/steps)
    }
  }
}
