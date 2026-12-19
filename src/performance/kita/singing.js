import { beat,sectionAt } from '../score.js'
import { curves } from './curves.js'

// 193 bpm, downbeats measured on the P4 transients against the stage
// score. The same offset is applied to all four sources and articulators.
export const offset=.094
// Sung articulation only: 34 ms preparation plus 50 ms for frame delivery.
const lipLead=.034+.050
const {min,max,sin,cos,PI}=Math
export const smooth=(l,h,x)=>{const u=max(0,min(1,(x-l)/(h-l)));return u*u*(3-2*u)}
export const pulse=(t,c,w)=>Math.exp(-(((t-c)/w)**2))
const tau=2*PI
const sections=[[14.77,78.21],[89.35,152.91],[162.12,207.78]]
// Score seconds: leave the audience, settle, release, face front. Each
// gesture spans a musical figure, never an individual gap in the vocal stem.
const looks=[
  ['strings',2.62,3.23,4.03,4.73],
  ['strings',9.23,9.92,11.42,12.26],
  ['strings',79.78,80.32,81.19,81.94],
  ['lead',82.56,83.5,84.87,85.88],
  ['strings',86.27,86.81,87.22,87.82],
  ['lead',154.46,155.39,156.61,157.65],
  ['strings',158.7,159.36,160.05,160.62],
  ['strings',209.36,210.11,211.03,211.83],
  ['lead',213.1,214.08,215.23,216.34],
  ['strings',217.45,218.19,219.12,219.93]
]
function instrumentalLook(time){
  for(const [target,a,b,c,d] of looks){
    if(time<a-.12||time>d+.1)continue
    const hold=t=>smooth(a,b,t)*smooth(d,c,t)
    const head=hold(time)
    return {glance:target==='strings'?head:0,turn:target==='lead'?head:0,
      target,eyes:hold(time+.12),follow:hold(time-.1)}
  }
}
// A long breath, a pause between lines, a glance down at the frets.
// Millisecond syllabic gaps are handled by the lips, never by the spine.
const breaths=[[20.46,.20],[24.51,.14],[30.39,.16],[34.45,.19],[41.83,.16],
  [50.67,.18],[55.48,.17],[65.01,.14],[69.78,.14],[74.93,.23],[77.36,.14],
  [95.1,.19],[99.18,.14],[105.21,.16],[109.18,.16],[114.01,.15],[118.92,.17],
  [123.72,.13],[129.83,.21],[139.64,.14],[144.55,.15],[149.5,.23],[167.04,.15],
  [172.22,.16],[176.94,.18],[182.68,.2],[184.27,.17],[194.32,.16],[199.08,.16],[204.16,.22]]
const blinkTimes=[.6,3.9,7.4,10.14,13.26,16.23,20.43,23.54,27.16,30.41,34.24,38.65,
  41.82,44.36,48.71,51.13,54.94,58.1,60.03,64.99,69.85,73.27,77.27,79.23,
  83.71,88.43,92.87,95.02,99.1,102.4,105.23,108.84,114.09,118.56,122.76,126.19,
  129.82,132.83,134.59,139.63,141.64,144.28,149.47,153.4,155.01,159.68,161.22,
  164.46,167.04,171.91,174.8,179.49,182.41,184.14,186.17,189.3,194.31,197.43,
  199.01,204.18,208.29,210.73,214.4,218.16,221.7,226.]
const held=[[33.76,.34],[49.44,.42],[55.31,.37],[59.56,.32],[67.86,.33],
  [74.09,.36],[108.5,.4],[125.16,.24],[130.14,.27],[137.77,.27],[148.52,.41],
  [162.79,.32],[166.56,.44],[171.52,.39],[180.55,.66],[184.7,.18],[188.84,.26],
  [198.14,.44],[202.92,.39],[206.67,.41],[220.3,.53]]
function channel(t,k){
  const x=t*50,lo=Math.floor(x),f=x-lo,j=lo*5+k
  if(lo<0||j+5>=curves.length)return k===2?.55:0
  return (curves[j]+(curves[j+5]-curves[j])*f)/255
}
export function vocalAt(time){
  const t=time-offset,tongue=t+lipLead,section=sectionAt(time)
  const hook=+(section.kind==='hook'),quiet=+(section.kind==='bridge'&&time<173)
  const intensity=hook?1:section.kind==='lift'?.71:quiet?.28:.56
  const level=channel(t,4),seal=channel(tongue,3)
  let near=0,phrase=0,breath=0,inhale=0,blink=0
  for(const [start,end] of sections){
    near=max(near,smooth(start-1.47,start-.074,t)*smooth(end+1.33,end+.08,t))
    phrase=max(phrase,smooth(start-.07,start+.02,t)*smooth(end+.14,end-.03,t))
    inhale+=pulse(t,start-.235,.166)
    breath+=pulse(t,start-.5,.28)+pulse(t,end+.43,.33)
  }
  for(const [c,d] of breaths)if(Math.abs(t-c)<1){
    const v=pulse(t,c,d)
    breath+=v
    inhale+=v*(1-level)
  }
  for(const c of blinkTimes)if(Math.abs(t-c)<.16)
    blink=max(blink,smooth(c-.071,c-.009,t)*smooth(c+.111,c+.015,t))
  for(const [c,w] of held)if(Math.abs(t-c)<w*2)
    blink=max(blink,smooth(c-w,c-w*.39,t)*smooth(c+w,c+w*.4,t))
  const open=max(channel(tongue,0),(.083+.074*near)*inhale*(1-seal))
  const round=channel(tongue,1),width=channel(tongue,2)
  // Broad vocal energy drives the neck. The jaw keeps the original 50 Hz contour.
  const line=.27*level+.2*(channel(t-.08,4)+channel(t+.08,4))+.125*(channel(t-.17,4)+channel(t+.17,4))+.04*(channel(t-.27,4)+channel(t+.27,4))
  const lift=line*intensity
  const smile=.32+.27*hook+.099*sin(t*1.9)-.17*quiet-.088*round
  const phase=tau*time/beat
  const sway=sin(phase*.124+.4)*.67+sin(.99*t+1.55)*.33
  const weight=sin(phase*.0625+.14)
  const downbeat=.5-.5*cos(phase*.5)
  const release=smooth(218.8,223,t),playing=smooth(.4,2.2,time)*(1-release)
  const bob=playing*(.66*sin(phase*.5-.38)+.34*sin(phase*.25))
  const focus=!near&&!phrase&&instrumentalLook(time)
  return {t,section:section.kind,hook,quiet,level,line,seal,near,phrase,breath,inhale,open,round,width,
    smile:smile+.18*(focus?.turn||0),blink,lift,phase,sway,weight,downbeat,release,playing,bob,
    glance:0,turn:0,...focus}
}

