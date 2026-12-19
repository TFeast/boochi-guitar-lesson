import {kitNotes,step} from './score.js'

// Concert transcription of the first kit. Bar numbers include the two
// preparation bars. Each hexadecimal digit is one 16th within the bar.
// Keep the feet separate from the sticking, including unison accents.
// These are strokes; the beater, pedal and tips still have to make contact.
export function blueDrums(countIn){
  const events=[...countIn]
  function measure(bar){
    const slots=Array.from({length:16},()=>[])
    function hit(slot,part,limb,velocity,delay=0){
      slots[slot].push({role:'drums',bar,time:((bar-1)*16+slot)*step+delay,duration:step,
        midi:kitNotes[part],velocity,part,limb})
    }
    function each(seq,fn){
      for(const c of seq)fn(parseInt(c,16))
    }
    function kick(seq){each(seq,i=>hit(i,'kick','RF',i%4?105:116))}
    function hats(seq,part='open',crashes=''){
      const right=part==='ride',limb=right?'R':'L'
      each(seq,i=>{
        const crash=crashes.includes(i.toString(16))
        hit(i,crash?'crash'+limb:part,limb,crash?117:i%4?65:part==='hat'?79:90)
      })
    }
    function back(seq,hand='R',v=116){each(seq,i=>hit(i,'snare',hand,i%4?v-7:v))}
    function ghosts(seq,hand='R'){each(seq,i=>hit(i,'snare',hand,48))}
    function roll(seq,first='R'){
      let hand=first
      each(seq,i=>{
        // The pickup before beat three is much softer on the repeat.
        const soft=bar===104&&i===6
        hit(i,'snare',hand,soft?67:i%2?78:i%4?102:112)
        hand=hand==='L'?'R':'L'
      })
    }
    // The tom ostinato alternates with the downbeats. A rimshot on
    // beats two and four would mask the fingerpicked guitar here.
    function toms(beats,offbeats){
      each(beats,i=>hit(i,'floor','R',i%8?98:93))
      each(offbeats,i=>hit(i,'tom1','L',i%4?79:88))
    }
    const q='048c'
    if(bar===2){
      // A quiet bass drum under the fourth open hi-hat, before the rake.
      hit(12,'kick','RF',52)
    }else if(bar===96){
      // A single soft pickup just behind beat four. The two low modes
      // match the count-in kick. The crash waits for the next bar.
      hit(12,'kick','RF',46,.024)
    }else if([3,5,7,64,66,68,124,126,128,168,170,172].includes(bar)){
      kick('028a');back('47e')
      hats(q,'open',[3,64,124,168].includes(bar)?'0':'')
    }else if([4,8,65,69,125,129,169].includes(bar)){
      kick('28a');hats('048')
      back(bar===4?'47':'4')
      if([65,169].includes(bar))ghosts('7')
      roll('cdef','L')
    }else if([6,67,127,171].includes(bar)){
      kick('28c');hats('048');back('4');roll('abcdef','L')
    }else if(bar===173){
      kick('28ae');hats(q);back('4c')
    }else if([9,58,70,118,130,162].includes(bar)){
      kick('06ae');back('48c');hats(q,'open','0')
    }else if([10,71,131,175].includes(bar)){
      kick('26a');back('048ce');hats(q)
    }else if([11,72,132,176].includes(bar)){
      hit(0,'open','L',107)
      // The first choke belongs to the same short splash as the downbeat.
      // Waiting an eighth here makes the foot audible as a second accent.
      if(bar===11)hit(1,'pedal','LF',40)
      else hit(bar===72?2:6,'pedal','LF',58)
    }else if(bar>=13&&bar<20||bar>=73&&bar<80||bar>=37&&bar<43||bar>=97&&bar<103){
      kick(q)
      const first=bar===37||bar===97
      if(first)hats('0','open','0')
      toms(first?'48c':q,bar===37?'ae':bar===97?'26ae':bar===17?'26a':'26ae')
    }else if(bar===20||bar===80){
      kick('048');toms('048','26');back('a')
      hats('c');roll('ef','L')
    }else if(bar>=21&&bar<=28||bar>=81&&bar<=88){
      const cut=bar===28||bar===88
      kick(bar===28?'048':q);back(cut?'4ac':'4c')
      hats(cut?'048':'048c','hat',bar===21||bar===81?'0':'')
      hats(cut?'2c':'26ae','open',cut?'c':'')
    }else if(bar===43||bar===103){
      kick(q);roll('23456');roll('89abc');roll('ef')
    }else if(bar===44||bar===104){
      kick(q);roll('23456');roll('8');roll('abcdef')
    }else if(bar===45||bar===105){
      kick('48c')
    }else if(bar>=46&&bar<=51||bar>=106&&bar<=111||bar>=150&&bar<=155||
      [54,55,114,115,158,159].includes(bar)){
      kick(bar===111?'028a':bar===49||bar===109?'08ae':'08a')
      const ride=[46,47,48,49,50,51,106,107,108,109,110,111,150,151,152,153,154,155].includes(bar)
      const hand=ride?'L':'R'
      hats(q,ride?'ride':'open',[46,50,54,106,110,114,150,154,158].includes(bar)?'0':'')
      back('4c',hand)
      if([47,48,49,107,108,151].includes(bar))ghosts('7',hand)
    }else if([52,112,156].includes(bar)){
      kick('06c');hats('06c','ride','06c')
      // End each roll with the opposite hand from the next cymbal.
      roll('2345');roll('89ab');roll('ef','L')
    }else if([53,113,157].includes(bar)){
      kick(q);hats('0','open','0')
      if(bar===157)roll('23456789abcdef','L')
      else{roll('234567');roll('9abcdef')}
    }else if([56,116,160].includes(bar)){
      kick('026ae');back('4c');hats('06e','open','06e')
    }else if([57,117,161].includes(bar)){
      kick(bar===161?'268c':'28c');hats('4');back('4')
      if(bar===57)ghosts('7')
      if(bar===161){back('8');roll('bcdef')}
      else roll('9abcdef')
    }else if(bar>=59&&bar<=61||bar>=119&&bar<=121||bar>=163&&bar<=165||bar===174){
      kick('26ae');back(q);hats(q)
    }else if([62,122,166].includes(bar)){
      kick(q);hats('0','ride','0');back('0','L')
      hit(4,'floor','R',95)
      each('68ace',i=>hit(i,i%4?'tom1':'snare',i%4?'L':'R',i===14?112:99))
    }else if([63,123,167].includes(bar)){
      kick('2a');back('08')
    }else if(bar>=140&&bar<=147){
      kick('06a');back('8')
      hats('0468c','hat',bar===140?'0':'')
      if(bar===147)back('e')
      else{ghosts('e','L');ghosts('f')}
    }else if(bar===177){
      back('ac');kick('e');hats('e','ride','e')
    }
    // No automatic fills in the exposed vocal, solos or caesuras.
    for(const strokes of slots)events.push(...strokes)
  }
  for(let bar=2;bar<=177;bar++)measure(bar)
  return events
}
