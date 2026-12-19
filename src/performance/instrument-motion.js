import {BufferAttribute,DynamicDrawUsage} from 'three'

// Strings occupy consecutive blocks of the position buffer. Track the
// amount of bend/vibration, not the score time, so a rest or a seek that
// leaves a string in the same shape needs no work. Keep pending ranges if
// the renderer skipped a frame or the guitar was outside the frustum.
export function stringMotion(position,count){
  const span=position.array.length/count
  const state=Array.from({length:count},()=>({}))
  let dirty=false
  function change(s,end,press,offset,wave,partial,fret){
    const prev=state[s-1]
    if(prev.end===end&&prev.press===press&&prev.offset===offset&&
      prev.wave===wave&&prev.partial===partial&&prev.fret===fret)return false
    prev.end=end;prev.press=press;prev.offset=offset
    prev.wave=wave;prev.partial=partial;prev.fret=fret
    dirty=true
    const start=(s-1)*span
    for(const range of position.updateRanges)if(range.start===start&&range.count===span)return true
    position.addUpdateRange(start,span)
    return true
  }
  function finish(){
    if(dirty)position.needsUpdate=true
    dirty=false
  }
  return {change,finish}
}

// Closed rings on the straps and leads use packed xyz attributes and a
// fixed triangle index. Accumulate the same area-weighted normals in index
// order, including the Float32 rounding after each triangle contribution.
export function surfaceNormals(geometry){
  const positions=geometry.attributes.position.array
  const normal=geometry.attributes.normal??new BufferAttribute(new Float32Array(positions.length),3)
  geometry.setAttribute('normal',normal.setUsage(DynamicDrawUsage))
  const n=normal.array,indices=geometry.index.array
  return ()=>{
    n.fill(0)
    for(let i=0;i<indices.length;i+=3){
      const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
      const ax=positions[a]-positions[b],ay=positions[a+1]-positions[b+1],az=positions[a+2]-positions[b+2]
      const cx=positions[c]-positions[b],cy=positions[c+1]-positions[b+1],cz=positions[c+2]-positions[b+2]
      const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax
      n[a]+=x;n[a+1]+=y;n[a+2]+=z
      n[b]+=x;n[b+1]+=y;n[b+2]+=z
      n[c]+=x;n[c+1]+=y;n[c+2]+=z
    }
    for(let i=0;i<n.length;i+=3){
      const x=n[i],y=n[i+1],z=n[i+2]
      const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
      n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale
    }
    normal.needsUpdate=true
  }
}
