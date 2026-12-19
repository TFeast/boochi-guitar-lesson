// Pick attacks in the right-hand guitar of P5. Positions are sixteenths
// from the bar line. A negative pitch marks a short dead stroke. A slide
// or ringing note without another attack does not start another stroke.
export function leadBreaks(step){
  const notes=[]
  function row(bar,slots,pitches){
    if(slots.length!==pitches.length)throw Error('picked notes and pitches disagree at bar '+bar)
    for(const [i,slot] of slots.entries()){
      const midi=Math.abs(pitches[i]),muted=pitches[i]<0
      const time=((bar-1)*16+slot)*step
      const prev=notes.at(-1)
      const down=!prev||time-prev.time>3.3*step||prev.direction==='up'
      const velocity=muted?70:down?109:94
      notes.push({role:'lead',bar,time,midi,velocity,direction:down?'down':'up',
        duration:0,bend:0,muted})
    }
  }

  // The second bar answers on the upbeat. The high C# carries across
  // the bar line and the fourth beat is different on each repetition.
  const call=[69,68,66,64,69,71,73]
  const reply=[69,71,68,68,68,64]
  const low=[69,68,66,64,71,71,73]
  const answer=[69,71,64,66,64]
  row(3,[0,2.16,4,6.18,9.83,12.04,13.85],call)
  row(4,[1.62,4.1,5.84,10.32,11.87,14.71],reply)
  row(5,[0,2.14,4.15,6.12,9.89,12.12,13.83],low)
  row(6,[1.9,3.69,5.7,10.26,12.14],answer)
  row(7,[-.28,1.83,3.84,5.95,9.8,11.98,13.64],call)
  row(8,[1.71,3.79,6.07,10.29,12.13,14.41],reply)
  // Rake into the upper register, then clipped attacks and dead notes.
  row(9,[.06,3.85,8.19,12.01,13.8],[71,73,66,69,71])
  row(10,[.1,1.74,3.41,6.13,8.16,9.83,12.11,14.14],[71,71,73,76,76,73,73,73])
  row(11,[-.04,2.21,3.49,5.89,7.24,10.08,11.8,13.12,13.93],
    [78,78,76,-76,71,73,-73,-73,73])
  row(12,[-.19,1.87,3.78,5.89,9.3,9.96,10.84,11.75],[-73,66,68,64,-64,66,-66,66])
  row(13,[0],[76])

  // Let the opening cut ring out. Do not keep cycling a verse figure
  // through the vocal break or pick every partial of the rising slide.
  // First verse. The 87 over the open B is a harmonic. The A
  // underneath it is the stopped G string, not a second high lead.
  row(17,[3.39,8.36,12.68],[54,59,57])
  row(18,[.6,6.33,12.75,14.86],[64,59,57,59])
  row(19,[.94,4.45,8.1,10.18,12.44,13.93],[57,69,64,66,71,73])
  row(20,[0,1.98,3.99,6.09,9.84],[69,71,71,71,76])

  const question=[-69,69,68,69,68,66,64,66]
  row(21,[0,1.81,4.04,5.97,8.01,10.48,11.91,14.06],question)
  row(22,[.17,2.11,3.94,5.88,7.96,9.95,12.47,14.38],[-66,-69,74,73,-73,74,71,74])
  row(23,[0,2.11,4.29,5.98,8.02,10.05,11.72,14.24],question)
  row(24,[-.04,2.21,3.9,6.33,7.77,10.2,12.04,14.02],[-74,-74,74,76,-76,73,74,78])
  row(25,[.11,2.09,3.98,5.87,7.61,9.84,11.28,14.22],question)
  row(26,[3.98,8.05,9.47,11.87,13.91],[-66,-66,66,69,73])
  row(27,[-.33,4.04,7.83,13.25],[66,66,64,64])
  row(28,[.36,4.06,7.91,12.08],[71,71,68,68])

  row(64,[.18,1.67,3.85,6.18,9.74,12.19,13.44],call)
  row(65,[1.77,4,5.77,9.98,11.85,14],reply)
  row(66,[-.08,1.88,4.01,5.72,9.52,11.73,13.54],low)
  row(67,[1.81,3.57,5.68,10.07,11.81],answer)
  row(68,[-.15,2.02,3.65,5.76,9.92,12.45,13.7],call)
  row(69,[1.89,3.92,6,10.34,11.91,14.51],reply)
  // The ascending run accelerates before the sustained high note.
  row(70,[.03,1.55,4.15,6.3,7.94,9.32,10.64,11.91,13.14,14.44],
    [68,71,73,76,66,68,69,71,73,74])
  row(71,[-.07,.91,2.31,4.57,6.31,10.25,11.75],[76,78,81,76,80,76,83])

  // Bars 73-80: the muted eighths are in the LEFT channel. On the lead
  // side just three attacks ring through the first four bars. The repeat
  // adds a C# above the A, then the scratch and pickup out of the rest.
  row(73,[-.06,6.07,12.46],[78,76,69])
  row(77,[-.19,6.47,12.01],[78,76,69])
  row(78,[4.2],[73])
  row(80,[5.9,8.01,9.87],[-73,-71,76])
  row(81,[.09,1.93,3.65,6.1,8.11,10.12,11.78,14.31],question)
  row(82,[3.99,6,7.67,9.75],[-66,73,-73,73])
  row(83,[-.12,2.26,3.68,6.03,7.97,10.08,11.79,14.32],question)
  row(84,[.08,2.06,3.83,5.89,8.12,10.08,12.04,13.93],[-74,-74,81,80,-80,80,81,73])
  row(85,[0,1.68,4.4,5.97,8.15,10.03,11.82,14.03],question)
  row(86,[3.93,6.43,8.42,10.31,11.92,14.08],[-66,-66,-66,66,69,73])
  row(87,[.36,3.91,7.61,12.34],[66,66,64,64])
  row(88,[.36,4.41,7.86,12.05],[71,71,68,68])

  for(const [i,n] of notes.entries()){
    const end=(n.bar<=28?28:88)*16*step
    const gap=(Math.min(notes[i+1]?.time??end,end)-n.time)/step
    const sustain=n.bar===13?3.6:n.bar===71?6.14:n.bar===20||n.bar===80?2.83:gap-.1
    n.duration=step*Math.min(n.muted?.66:sustain,gap-.1)
  }
  return notes
}
