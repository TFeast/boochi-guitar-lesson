import {kitNotes} from '../score.js'
import {bar,step} from './clock.js'

const quarters=[0,4,8,12]
// Local pushes and delays of the beater, in milliseconds. In the two
// turnaround figures the foot falls behind, then ahead of the hands.
// Keep the count, downbeat and other instruments on the same clock.
const footTiming={
  8:{14:18},27:{6:18},28:{6:14},30:{6:14},31:{10:14},
  33:{4:16},59:{2:26,4:20},61:{2:-18,8:-34,10:-29,14:-18},
  64:{0:20,8:16,12:13}
}

// Bar 0 is the count-in. All numbers inside a bar are sixteenth slots.
// Keep the pulse on the house clock. The only sounds are contacts of
// a stick, beater or pedal. No fill is inferred from a ringing drum.
export function drumPart(){
  const events=[]
  for(let b=0;b<=66;b++){
    function hit(slot,part,limb,velocity,ms=0){
      events.push({role:'drums',song:2,bar:b,time:bar(b-1,slot)+ms*.001,duration:step,
        midi:kitNotes[part],velocity,part,limb})
    }
    function kick(...slots){
      for(const i of slots)hit(i,'kick','RF',i%4?100:i%8?110:117,footTiming[b]?.[i])
    }
    function snare(i,hand='R',velocity=115){hit(i,'snare',hand,velocity)}
    function cym(i,part='hat',velocity=77){
      hit(i,part,part==='ride'||part==='crashR'?'R':'L',velocity)
    }
    // Alternating strokes. A dash leaves room for the previous head to
    // decay. The accents are the strokes' relative strengths.
    function roll(start,pattern,accents){
      let j=0
      for(const [k,hand] of [...pattern].entries()){
        if(hand!=='-')snare(start+k,hand,accents[j++])
      }
    }
    if(!b){
      quarters.forEach((i,j)=>cym(i,'open',[95,101,103,114][j]))
    }else if(b<=7||b>=51&&b<=58){
      kick(0,4,10)
      if([1,5,7].includes(b))kick(14)
      snare(6,'R',110)
      snare(12,'R',119)
      const crash=[1,5,51,55].includes(b)
      cym(0,crash?'crashL':'hat',crash?115:91)
      cym(4,'hat',86)
      cym(8,'hat',79)
      if([53,54,56,57].includes(b))cym(10,'hat',63)
      const loose=b===4||b===52||b===56
      cym(12,loose?'open':'hat',90)
      if(loose)hit(14,'pedal','LF',70)
      // A right-panned low tom answers the backbeat. It has a distinct
      // 85 Hz attack and no second kick transient.
      if(b<=7||[51,52,57,58].includes(b))hit(8,'floor','R',b===6?94:75)
      if(b===4)hit(15,'floor','R',86)
      if(b===52)hit(15,'tom1','R',92)
      if(b===54)snare(15,'R',71)
    }else if(b===8){
      kick(0,4,8,12,14)
      cym(0,'crashL',119);snare(0)
      cym(4,'open',95);snare(4,'R',102)
      roll(6,'LRLRLRLRLR',[68,82,104,62,112,64,118,66,94,79])
    }else if(b===9){
      hit(0,'pedal','LF',49)
    }else if(b===34){
      // Only the previous snare is decaying here.
      continue
    }else if(b===10){
      kick(10)
      snare(12)
    }else if(b<=24){
      kick(...quarters)
      snare(4,'R',b===12||b===23||b===24?103:116)
      snare(12,'R',b===18?119:109)
      // Let the offbeat breathe, closing the hats with the next beat.
      for(const i of quarters){
        const crash=!i&&(b===11||b===19)
        cym(i,crash?'crashL':'hat',crash?113:i%8?68:75)
        if(!crash&&(b!==18||i!==12))cym(i+2,'open',i%8?70:78)
      }
      if(b===18)roll(14,'LR',[99,113])
    }else if(b===25){
      kick(...quarters)
      cym(0);cym(2,'open',70);cym(4)
      snare(4);snare(7,'L',59);snare(8)
      cym(12,'hat',69)
      hit(14,'floor','R',86)
    }else if(b===26){
      kick(...quarters)
      cym(0);cym(4,'hat',66)
      snare(2,'R',60);snare(6,'R',77)
      roll(8,'L-R-L-R',[104,113,117,80])
    }else if(b<=30){
      kick(0,6)
      if(!(b%2))kick(3)
      snare(8)
      cym(0,b%2?'crashL':'hat',b%2?111:72)
      cym(4,'hat',67);cym(8,'open',84)
      if(b===30){
        kick(10)
        hit(12,'tom1','L',102)
        roll(14,'LR',[111,79])
      }else{
        cym(12,'hat',68)
        if(b===28)snare(14,'R',107)
        else roll(14,'LR',[65,81])
      }
    }else if(b<=32){
      kick(0,8,10)
      snare(4);snare(12)
      if(b===31){
        cym(0,'crashL',108)
        snare(7,'L',59)
        hit(14,'floor','R',84)
      }else{
        hit(2,'tom1','L',77)
        cym(8,'hat',72)
      }
      cym(4,'hat',79);cym(12,'hat',83)
      hit(6,'floor','R',80)
    }else if(b===33){
      kick(...quarters)
      roll(2,'RLR-L-RLRLRLRL',[69,103,106,107,105,63,112,78,111,113,117,122])
    }else if(b===42){
      kick(...quarters)
      cym(0,'crashR',105)
      roll(2,'LRLRLR-LRLR',[69,78,115,55,79,71,60,82,64,106])
      hit(14,'floor','R',86)
      hit(15,'floor','R',81)
    }else if(b===50){
      kick(...quarters)
      cym(0,'ride',78);cym(4,'ride',82);cym(8,'ride',76)
      snare(4,'L');snare(7,'L',64)
      roll(10,'L-R-L',[107,104,118])
    }else if(b<=49){
      kick(...quarters)
      const crash=b===35||b===39||b===47
      if(b===35)snare(0,'L',92)
      snare(4,'L',115)
      snare(12,'L',[37,38,48].includes(b)?81:109)
      for(const i of quarters){
        if(!i&&b===43)cym(i,'hat',72)
        else if(!i&&crash)cym(i,'crashR',111)
        else cym(i,'ride',i%8?72:82)
      }
      // Soft snare taps straddle beat three. They are much quieter
      // than the main backbeats and do not move the ride hand.
      if([36,38,40,44,46,48].includes(b))snare(7,'L',54)
      if([36,37,39,40,44,45,46,48].includes(b))snare(9,'L',52)
      if(b===38||b===46)snare(15,'L',62)
    }else if(b<=62){
      kick(2,4,10)
      if(b!==62)kick(14)
      if(b%2){
        kick(8)
        snare(3,'R',b===61?91:58)
      }else hit(8,'floor','R',89)
      snare(0);snare(6,'R',109);snare(12,'R',116)
      cym(0,b%2?'crashL':'hat',b%2?115:94)
      cym(4,'hat',85);cym(8,'hat',80);cym(12,'hat',92)
    }else if(b===63||b===65){
      kick(...quarters)
      if(b===63){snare(0,'L');snare(3,'L',110)}
      else hit(3,'tom1','L',61)
      snare(6,'L');snare(9,'L',b===63?111:74)
      snare(12,'L');snare(15,b===63?'L':'R',74)
      for(const i of quarters){
        if(!i)cym(i,b===63?'crashR':'crashL',114)
        else cym(i,'ride',81)
      }
    }else if(b===64){
      kick(...quarters)
      cym(0,'ride',70);cym(4,'ride',76)
      snare(2,'L');snare(5,'L',73)
      snare(8,'L',111);snare(11,'R',58);snare(12,'L',111)
      hit(13,'tom2','R',79);hit(15,'floor','R',107)
    }else{
      // The last short metallic attack closes immediately. Two full
      // crash tails here would ring for another two seconds.
      kick(...quarters)
      cym(0,'open',87);cym(4,'hat',67);cym(8,'hat',80)
      snare(2);snare(6,'R',64);snare(10,'R',109)
      snare(12);cym(12,'open',77)
      snare(14,'R',122);cym(14,'hat',98)
    }
  }
  return events.sort((a,b)=>a.time-b.time)
}
