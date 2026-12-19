import {arrange} from '../score.js'
import {recordedRhythm} from '../kita/chart.js'
import {recordedBass} from '../bass-recording.js'
import {concertLead} from '../lead/recording.js'
import {returnDuration} from '../lead/tones.js'
import {bar,step,cue,end,secondSections} from './clock.js'
import {drumPart} from './drums.js'
import {blueDrums} from '../drum-chart.js'
import {bassPart} from './bass.js'
import {rhythmPart} from './rhythm.js'
import {leadPart} from './lead.js'
import {firstCall} from './solo.js'

// Only the live four-piece set is extended. Keep the standalone first
// song rehearsals and the guest's rhythm challenge on their own charts.
export function liveArrangement(){
  const a=arrange(),{score}=a,{tracks}=score
  const lead=concertLead(tracks.lead)
  const bass=recordedBass()
  const rhythm=recordedRhythm(tracks.rhythm)
  a.leadPart=tracks.lead=lead.concat(leadPart())
  a.bassPart=tracks.bass=bass.concat(bassPart())
  a.rhythmPart=tracks.rhythm=rhythm.concat(rhythmPart())
  tracks.drums=blueDrums(a.countIn).concat(drumPart())
  for(const list of [...Object.values(a.limbs),...Object.values(a.hits)])list.length=0
  for(const e of tracks.drums){
    ;(a.limbs[e.limb]??=[]).push(e)
    ;(a.hits[e.part]??=[]).push(e)
  }
  // Reset the lift during the MC. The close shot catches the switch
  // bottoming out before the band hears the first fast picked phrase.
  score.pedals.push(
    {song:2,bar:0,time:cue(3),pressTime:cue(3)-returnDuration-step,effect:'BOOST',on:false},
    {song:2,bar:0,time:cue(firstCall),pressTime:cue(firstCall)-returnDuration,effect:'BOOST',on:true})
  for(const [n,on] of [[10,false],[50,true]]){
    const time=bar(n)
    score.pedals.push({song:2,bar:n+1,time,pressTime:time-returnDuration-step,effect:'BOOST',on})
  }
  score.duration=end
  score.sections=score.sections.concat(secondSections)
  a.all=Object.values(tracks).flat().sort((x,y)=>x.time-y.time)
  return a
}
