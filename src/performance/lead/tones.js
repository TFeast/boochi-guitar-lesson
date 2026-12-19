// P5 is the printed stereo pair of guitars. These are stage directions
// inferred by ear on the performance clock, not isolated pedal telemetry.
// The feedback before the opening riff is already driven.
const opening={DRIVE:true,BOOST:false}
// After the switch latches the foot still has to clear the board, land
// and take weight. Finish that entire motion a sixteenth before the sound.
export const returnDuration=.49

// Offsets locate the changes in the audio. The squeal before chorus II
// and the pickup into the solo both precede their section starts.
export function toneCues(step){
  return [
    [29,-.035,'DRIVE',false],   // slide into separated arpeggios
    [46,-.078,'DRIVE',true],    // in the break before the band comes back
    [89,-.045,'DRIVE',false],   // second slide and clean arpeggio
    [105,-.090,'DRIVE',true],   // exposed high pickup, one full bar early
    [124,-.222,'BOOST',true],   // short gap before the solo run-in
    [132,-.026,'DRIVE',false],  // let the brighter bridge notes ring
    [149,0,'BOOST',false],      // reset the solo lift during the dying tail
    [150,-.078,'DRIVE',true],   // key change
    [172,-.043,'BOOST',true]    // high bends into the last tremolo climb
  ].map(([bar,offset,effect,on])=>{
    const time=(bar-1)*16*step+offset
    return {bar,time,pressTime:time-returnDuration-step,effect,on}
  })
}

export function toneAt(events,t){
  const enabled={...opening}
  let previous,next
  for(const event of events){
    if(event.time>t){next=event;break}
    enabled[event.effect]=event.on
    previous=event
  }
  return {enabled,previous,next}
}
