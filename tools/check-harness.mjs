// Inspect the finished, skinned meshes. Both strap edges and the slider
// must clear the shirt, player and lacquer. The metal pins are anchors.
import assert from 'node:assert/strict'
import {Box3,Ray,Triangle,Vector3} from 'three'

const point = (m,i) => m.getVertexPosition(i,new Vector3()).applyMatrix4(m.matrixWorld)
const ray = new Ray(), intersection = new Vector3()
function cuts(a,b,t) {
  ray.origin.copy(a)
  const length=ray.direction.subVectors(b,a).length()
  if(length<1e-8)return false
  ray.direction.divideScalar(length)
  return ray.intersectTriangle(t.a,t.b,t.c,false,intersection) && a.distanceTo(intersection)<=length
}
function crosses(t,other) {
  return cuts(t.a,t.b,other)||cuts(t.b,t.c,other)||cuts(t.c,t.a,other)
}

function triangles(mesh,visit) {
  const g=mesh.geometry, ix=g.index?.array
  const pts=[],tri=new Triangle(),bounds=new Box3()
  const at=i=>pts[i]??=point(mesh,i)
  for(let i=0;i<(ix?.length??g.attributes.position.count);i+=3){
    const a=ix?ix[i]:i,b=ix?ix[i+1]:i+1,c=ix?ix[i+2]:i+2
    tri.set(at(a),at(b),at(c))
    bounds.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
    visit(tri,bounds,Math.min(a,b,c))
  }
}

export function checkHarness(fig,frame) {
  const strap=fig.parent.getObjectByName('strap binding')
  const buckle=fig.parent.getObjectByName('strap slider')
  const last=strap.geometry.attributes.position.count/8-1
  const rows=Array.from({length:last+1},()=>({bounds:new Box3(),parts:[]}))
  for(const [row,x,y] of [[0,-.048,.44],[last,0,-.003]]){
    const mid=point(strap,row*8).lerp(point(strap,row*8+3),.5)
    const pin=frame.instrument.localToWorld(new Vector3(x,y,-.022))
    assert.ok(mid.distanceTo(pin)<1e-6,'strap detached at '+frame.t)
  }
  for(const m of [strap,buckle])triangles(m,(tri,box,i)=>{
    const row=rows[m===buckle?last:Math.floor(i/8)]
    row.bounds.union(box)
    row.parts.push({face:tri.clone(),box:box.clone()})
  })
  const area=new Box3()
  for(const r of rows)area.union(r.bounds)
  const cloth=fig.children.filter(m=>/^(身片 · |肩袖\.|衣领 · |短袖 · |BandPrint|Skin$|左肩前发|左颈后内发|[左右]衬发 )/.test(m.name))
  const body=frame.instrument.getObjectByName('black lacquer')
  for(const m of [...cloth,body])triangles(m,(tri,box)=>{
    if(!area.intersectsBox(box))return
    for(const r of rows){
      if(!r.bounds.intersectsBox(box))continue
      for(const part of r.parts)if(part.box.intersectsBox(box)){
        assert.ok(!crosses(tri,part.face)&&!crosses(part.face,tri),
          'strap intersects '+m.name+' at '+frame.t+'s')
      }
    }
  })
}
