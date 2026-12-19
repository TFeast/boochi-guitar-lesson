import {clamp,ease,mix,stringX,stringZ} from './tablature.js'
import {v,bandPads as pad} from './rig.js'
import {reachAlong as room} from '../../character/hand-constraints.js'

const fingers=['Index','Middle','Ring','Little']
const spread=[.005,.001,-.001,-.002]
const lift=[.007,.009,.0095,.012]
const atHeel=(y,limit)=>.5*(y+limit+Math.hypot(y-limit,.009))

// A low finger may cover several strings between its pad and base
// knuckle. Test the links against the wires in guitar space. Already
// fretted notes, bends and the speaking string keep their scored motion.
function dampStrings(f,b,left){
  const touches=[]
  if(!f.guard||f.bend||f.a.bend||f.a.gripY)return touches
  const inv=f.rotation.clone().invert()
  const local=p=>p.clone().sub(f.origin).applyQuaternion(inv)
  function contact(p,q,r0,r1){
    const d=q.clone().sub(p)
    const span=Math.max(1e-9,d.x*d.x+d.z*d.z)
    for(let s=1;s<=6;s++){
      if(s===f.a.string||f.stops[s])continue
      const dx=stringX(s,p.y)-p.x,dz=stringZ(p.y)-p.z
      const u=clamp((dx*d.x+dz*d.z)/span)
      const y=p.y+u*d.y
      const gap=Math.hypot(stringX(s,y)-p.x-u*d.x,stringZ(y)-p.z-u*d.z)
      const depth=clamp(mix(r0,r1,u)-gap,0,stringZ(y)-.007)*f.guard*mix(.48,1,ease(3,4,f.string))
      if(depth>(touches[s]?.depth??0))touches[s]={y,depth}
    }
  }
  for(const [i,hit] of left.entries()){
    if(i!==0&&!f.pressing[i].pressure)continue
    const joint=local(b[fingers[i]+'03L'].p)
    contact(local(hit.pad),joint,pad[i]+.0003,pad[i]+.00165)
    const middle=local(b[fingers[i]+'02L'].p)
    contact(joint,middle,pad[i]+.00165,pad[i]+.00245)
    if(f.string>3)contact(middle,local(b[fingers[i]+'01L'].p),pad[i]+.00245,pad[i]+.00295)
  }
  return touches
}

export function fretHand(f,rig,point,vector){
  const {b,arm,fretting,hands}=rig
  const {flat,palmX,center:y,dyad=0,brush=0,openD=0,openE=0}=f
  const arch=openD+openE
  // In first position keep the palm outside the treble edge. The thumb
  // can move back along the neck while the index reaches the first fret.
  // Use the same two planted shapes on both sides of a fast transfer.
  const gig=f.hinge!==undefined
  const openPosition=gig?ease(.475,.67,y):ease(.608,.651,y)
  const first=gig?ease(.006,.0337,f.nutReach??0):0
  const loose=gig?openPosition:0
  const reach=ease(.451,.376,y),deep=ease(.409,.35,y)
  const bend=f.bend/.0074
  const [indexPress,middlePress,ringPress,littlePress]=f.pressing.map(p=>p.pressure)
  const cover=ease(1,2.7,f.string)*f.guard*ease(.353,.36,y)
  // Higher-numbered strings allow a broader pad contact. The shorter
  // little finger needs the heel of the hand closer to the neck.
  const bass=ease(3,4,f.string)*f.guard*(1-ease(.424,.407,y))
  const lay=mix(cover*(1-littlePress),1,bass)
  const heelTurn=ease(.39,.363,y),lastFrets=ease(.367,.354,y)
  // Lower the knuckles and open the palm for a single line. At the heel
  // bring the elbow out and turn the hand as a unit around the cutaway.
  const x=.055+.006*(3-f.string)/2-.004*bend
  const depth=mix(-.044,-.014,reach)+.015*reach*(1-reach)
  const low=mix(-.051,-.014,reach)+.014*reach*(1-reach)+.003*deep
  const release=ease(.418,.393,y)
  // Send the wrist forward as the thumb stops bracing the neck.
  const advance=.002*release*(1-.78*heelTurn)-.013*ease(.45,.418,y)*ease(.381,.418,y)
  // Bring the wrist towards the nut for the held x02200. Roll the palm
  // clear of the neck and leave the index room to arch over the open B.
  const wristZ=.026*openPosition+loose*(.003+.0025*first)-.004*brush+advance+mix(depth,low,flat)+.0024*deep-.007*reach*(1-heelTurn)-.0035*lay
  const heelY=.432+.006*dyad*reach-.0148*heelTurn-(.0028+.001*bend)*lastFrets+.001*deep+.0002*release
  // Follow the paired slides towards the nut. The normal open-position
  // wrist stays too far back for two pads to hold the first fret.
  const glide=(f.a.glide||f.b.glide)?Math.max(0,y-.623)*.5:0
  const nutShift=glide+.023*brush
  // For A/G octaves over the open D, roll the whole hand around
  // the treble edge. Keep the wrist on the neck side of the heel.
  // Round off the wrist's turn at the nut and leave a few millimetres
  // of reach in reserve so the elbow does not straighten and snap back.
  const glideY=gig?.5*(y+.623-Math.hypot(y-.603,.018*ease(.556,.587,y))):Math.min(y+.010,.613)
  // Start rotating several frets before first position. Translate the
  // heel back by the projected knuckle travel while the hand turns.
  const alongNeck=mix(glideY,.605,gig?ease(.593,.633,y):openPosition)-.062*loose*(1-ease(.585,.65,y))
  const wristY=atHeel(alongNeck,heelY)+nutShift+.012*openD*ease(.475,.433,y)
    +(f.nutReach??0)-loose*(.001+.009*first)
  const leftWrist=point(mix(x,.0745,ease(.456,.415,y)),wristY,wristZ+.003*arch+.008*openD)
  const open=reach*clamp((palmX-.061)*15,-.17,.33)*ease(.35,.366,y)
  const index=.13*ease(.428,.401,y)*ease(.383,.40,y)*indexPress
  const little=.102*littlePress*flat*(1-reach)
  const tilt=.05+.19*indexPress*reach*flat*ease(3,2,f.string)*(1-deep)-.12*littlePress*cover*ease(2,3,f.string)*(1-reach)-.36*reach-deep*(.25+.16*bend)-(.18+.07*bend)*heelTurn+open-index
  // On wound strings rotate the knuckle row over the board so the
  // straightened finger can rest across the intervening strings.
  const outerReach=bass*littlePress*ease(5,6,f.string)*ease(.435,.42,y)
  const sweep=-.21-(.315+.56*reach)*dyad-.22*(f.string-4)-.32*reach-.295*littlePress-.35*deep-.31*ease(5,6,f.string)
  const along=-.18*reach+.06*deep-.07*littlePress+.16*outerReach
  // Roll the palm as a unit on the treble side so the index and
  // thumb can oppose without the little finger reaching sideways.
  const seat=(1-release)*ease(4,3,f.string)*(1-openPosition)
  const forward=vector(mix(mix(-.15,-.41-.14*heelTurn,reach),tilt,flat)+(.165+.075*bend)*lastFrets-seat*(.095-.062*littlePress)-.17*dyad-.145*release*(1-heelTurn),.012-.51*reach-.39*deep+.02*heelTurn+.032*lastFrets-little,1)
    .lerp(vector(sweep,along,1),bass).lerp(vector((gig?-.05+.15*first:.04)-.05*brush,(gig?1.14+.30*first:1)+.25*brush,1),openPosition).normalize()
  if(openD)forward.applyAxisAngle(vector(0,1,0),-.15*openD)
  const aim=point(.014+.006*(2-f.string),y,.012).sub(leftWrist)
  aim.addScaledVector(forward,-aim.dot(forward))
  const width=aim.clone().cross(forward).normalize()
  const roll=clamp((-.010-.008*ease(.367,.349,y))/aim.length(),-.7,.7)
  width.multiplyScalar(Math.sqrt(1-roll*roll)).addScaledVector(aim.normalize(),roll)
  const turn=(-.145+.07*ease(.515,.555,y)*ease(5,4,f.string))*indexPress-.04*middlePress+.08*ringPress+(.115-.155*reach*ease(5,6,f.string))*littlePress
  width.lerp(vector(turn,1,-sweep*turn-along),bass)
  width.lerp(vector(.035,1,0),dyad)
  if(loose)width.lerp(vector(-.42+.28*first,1,0),loose*(.55+.26*first))
  width.addScaledVector(forward,-width.dot(forward)).normalize()
  // Rock about the neck axis with the thumb as a fulcrum. The palm
  // takes the idle fingers with it while the pad stays on the fret.
  const twist=(f.roll??0)*mix(.045,.021,reach)
  if(twist){
    const axis=vector(0,1,0),pivot=point(0,y,-.022)
    leftWrist.sub(pivot).applyAxisAngle(axis,-twist).add(pivot)
    forward.applyAxisAngle(axis,-twist)
    width.applyAxisAngle(axis,-twist)
  }
  const leftQ=hands.L(forward,width)
  const hingeOpen=f.hinge??release
  const elbow=vector(0,-1+.8*hingeOpen,-.54-1.25*hingeOpen)
  const up=vector(0,0,1),across=up.clone().cross(width).normalize()
  const side=width.clone().addScaledVector(up,-width.dot(up))
  const treble=vector(1,0,0)
  const thumbLimit=point(.003+.006*reach+flat*(.01-.002*reach),
    atHeel(y+.011-.055*loose,.452),-.024+.00009*reach+(.00215+.00074*reach)*flat)
  const root=name=>b[name+'01L'].original.clone().applyQuaternion(leftQ).add(leftWrist)
  const length=(name,r)=>b[name+'01L'].length+b[name+'02L'].length+b[name+'03L'].length-r

  // Move the whole hand first. Bound that travel by each planted pad and
  // the thumb on the neck, leaving a small margin before full extension.
  // Set the knuckle height from the whole grip before solving a
  // finger. At the cutaway leave room for the short outer fingers.
  for(const [i,p] of f.pressing.entries())if(bass&&p.note&&p.note.string>=4){
    const h=root(fingers[i]).sub(f.origin).dot(up)
    const height=.016+.002*deep+littlePress*(.005*ease(5,6,f.string)+.004*reach)
      +.013*ringPress*ease(.427,.396,y)*ease(4,6,f.string)
    leftWrist.addScaledVector(up,(height-h)*p.pressure*bass)
    leftWrist.addScaledVector(vector(0,1,0),(-.016*reach-.007*littlePress)*bass*p.pressure)
  }
  // Keep the palm clear while the ring finger changes bass strings.
  const crossing=bass*ease(5,6,f.string)*(1-ringPress)*(1-indexPress)*(1-littlePress)*(1-middlePress)
  leftWrist.addScaledVector(up,.016*crossing)
  const heel=ease(.463,.43,y)
  const mid=root('Middle').sub(f.origin).dot(treble)
  let shift=Math.max((palmX-mid+.009*lay+.018*bass)*flat,-.001*flat+(heel-1)*.05)
  for(const [i,p] of f.pressing.entries()){
    if(!p.pressure)continue
    const name=fingers[i]
    const target=point(p.x,p.y,.0067+pad[i]+(p.relief??0))
    const max=room(root(name).sub(target),length(name,pad[i])-.00048+.000205*lay-.003*brush,treble)
    shift=Math.min(shift,mix(shift,max,p.pressure**2))
  }
  // At the nut tuck the palm in before the arm reaches full extension.
  const wristX=leftWrist.clone().sub(f.origin).dot(treble)
  const bound=mix(.086+.02*indexPress*(1-dyad),.065,ease(.545,.607,y))-nutShift
  const reserve=gig?.005*ease(.55,.588,y)*(1-ease(.615,.665,y)):0
  shift=Math.min(shift,bound-reserve-wristX)
  const freeShift=Math.min(shift,.086-wristX)
  shift=Math.min(shift,room(root('Thumb').sub(thumbLimit),length('Thumb',pad[4])-.00035,treble))
  const rootLimit=point(.021,atHeel(y+.015-.057*loose,.458),-.022)
  shift=Math.min(shift,room(root('Thumb').sub(rootLimit),length('Thumb',pad[4])-.002,treble))
  // Move closer so the index arches over D. The high E needs less
  // travel, leaving the side of the index in contact with the muted G.
  leftWrist.addScaledVector(treble,mix(shift,freeShift,release)-.005*openD-.002*openE)
  // Solve the two planted shapes before lifting the fingers. The short
  // interval without a planted pad must not send the entire hand back
  // to its unconstrained reach. Only solve the arm once after blending.
  if(f.palmOnly)return {leftWrist,leftQ,width,forward}
  if(f.palms){
    const fit=p=>fretHand({...f,...p,palmOnly:true},rig,point,vector)
    const {a,b,blend}=f.palms
    const start=fit(a),end=blend>0?fit(b):start
    leftWrist.lerpVectors(start.leftWrist,end.leftWrist,blend)
    leftQ.slerpQuaternions(start.leftQ,end.leftQ,blend)
    const turn=leftQ.clone().multiply(start.leftQ.clone().invert())
    width.copy(start.width).applyQuaternion(turn)
    forward.copy(start.forward).applyQuaternion(turn)
    across.crossVectors(up,width).normalize()
    side.copy(width).addScaledVector(up,-width.dot(up))
  }
  const errorL=arm('L',leftWrist,elbow,leftQ)
  // A fast move through the heel can cover the entire release zone
  // in a single frame. Start freeing the thumb on approach, then delay
  // seating it until the hand is clear on the way back. At either stop
  // this agrees with the stationary grip, including after a seek.
  const outer=Math.max(f.a.center,f.b.center),inner=Math.min(f.a.center,f.b.center)
  const innerRelease=ease(.418,.393,inner)
  const extra=Math.min(.068,Math.max(0,outer-.418))*innerRelease
  const freeThumb=gig?0:extra>0?innerRelease*ease(.418+extra,Math.max(inner,.393),y):release
  // Stay opposed to the fingertips even above the heel. Wrap the
  // proximal thumb around the treble edge before seating the pad.
  const brace=gig?ease(.46,.393,y):0
  const opposition=brace?v(.17,-.46,.87).normalize().applyQuaternion(leftQ)
    .lerp(vector(-.34,.66,-.63),brace).normalize():null
  const hand=fretting({release:freeThumb,opposition})
  const left=[]
  for(const [i,p] of f.pressing.entries()){
    const free=1-p.pressure,name=fingers[i]
    const base=root(name)
    // The released index can skim the strings behind the playing finger.
    // Keep the other pads low, with room to let an arpeggio ring.
    const guard=i===0?f.guard:0
    const hover=mix(lift[i]*(1-.35*reach),mix(.005+.002*i,stringZ(p.y)-.0067,guard),flat)
      +.003*guard*openD
    const support=p.note?0:p.pressure*.0026
    const curl=i===3?free*ease(.387,.349,y):0
    const target=point(p.x+(i===3?.004:0)*free+.018*curl,p.y+.022*curl,.0067+pad[i]+free*hover+support+(p.relief??0))
    const d=target.clone().sub(base)
    target.addScaledVector(side,(spread[i]-d.dot(width))*free/side.lengthSq())
    const limit=length(name,pad[i])
    const slack=.0105*loose*free+mix(.0026+.00055*i,.0015,guard)+(i===3?.002*free:0)
    const move=room(d.copy(target).sub(base),limit-slack,across)
    target.addScaledVector(across,move*(p.note?free:1-.55*p.pressure)*mix(.67,1,flat))
    d.copy(target).sub(base)
    if(d.length()>limit-.00025)target.copy(base).addScaledVector(d.normalize(),limit-.00025)
    for(let j=0;j<5;j++){
      d.copy(target).sub(base).normalize()
      const lateral=d.dot(width)
      const tuck=i===3 ? .12+.84*ease(.23,.35,Math.abs(lateral)) : .64+.56*ease(.35,.6,Math.abs(lateral))
      const pole=width.clone().cross(d).normalize().addScaledVector(width,-tuck*lateral)
      // Reduce the last joint's share of the curl to lay the pad down.
      const ratio=.24*loose*free+mix(i===3?.4:.72,.31-.185*cover,flat)
      const hit=hand.set(i,{goal:target,bend:pole,pad:pad[i],ratio:mix(ratio,.74,arch)})
      if(hit.flex>=.05||j===4){
        left.push(hit)
        break
      }
      // Move a hover across the strings before it can bend backwards.
      d.copy(target).sub(base)
      target.addScaledVector(across,Math.min(room(d,limit-.00012,across),.038*(.065-hit.flex)))
    }
  }
  // Slide the pad around the curved back of the neck instead of folding
  // the thumb to reach a fixed spot. Intersect the reach sphere with a
  // padded neck cross-section, leaving more room near the heel.
  const thumbBase=root('Thumb')
  const base=thumbBase.clone().sub(f.origin).applyQuaternion(f.rotation.clone().invert())
  const radius=length('Thumb',pad[4])-.00175*(1+reach)
  const back=-.025-.0065*bass*littlePress-.002*reach-.009*freeThumb*(1-freeThumb)
  const fore=b.ForearmL.p.clone().sub(leftWrist).applyQuaternion(f.rotation.clone().invert()).normalize()
  const dz=back-base.z
  const span=Math.sqrt(Math.max(0,radius**2-dz**2))
  // Slide along the back to approach a right angle to the forearm
  // without exceeding the width of the neck.
  let lo=Math.max(0,atHeel(y+.015-.057*loose,.458)-base.y)
  let hi=Math.max(lo,Math.sqrt(Math.max(0,span**2-Math.max(0,base.x-.015)**2)))
  for(let i=0;i<10;i++){
    const dy=(lo+hi)/2,dx=-Math.sqrt(Math.max(0,span**2-dy**2))
    if(dx*fore.x+dy*fore.y+dz*fore.z>0)lo=dy
    else hi=dy
  }
  const contact=vector(-Math.sqrt(Math.max(0,span**2-hi**2)),hi,dz)
  const thumbGoal=thumbBase.clone().add(contact)
  const hinge=v(1,0,0).applyQuaternion(b.Thumb01L.rest).applyQuaternion(leftQ)
  const natural=thumbGoal.clone().sub(thumbBase).cross(hinge).normalize()
  const thumbPole=vector(.08,.88,-.44-.24*reach).normalize().lerp(natural,.26+.13*deep)
    .lerp(forward,mix(.13,.12,reach)).lerp(vector(.6,.37,-.88),brace)
  // When the neck gives way to the body, fold with the palm instead
  // of pointing along the guitar and opening the web towards the wrist.
  const folded=v(-.68,-.15,.72).applyQuaternion(leftQ)
  folded.addScaledVector(treble,(.16+extra*3*ease(.393,.38,inner))*4*freeThumb*(1-freeThumb))
  const thumb=hand.set(4,{goal:thumbGoal,bend:thumbPole,pad:pad[4],curl:.098+.03*reach,fold:folded})
  return {left,thumb,leftWrist,errorL,touches:dampStrings(f,b,left)}
}
