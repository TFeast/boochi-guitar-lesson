// Faders are trims in dB. A neutral mix keeps the stage automation and
// the original gain staging, including each guitar's own saved patch.
export const tracks=['vocal','lead','rhythm','bass','drums']
export const strips=[...tracks,'master']
export const drums=['kick','snare','hat','toms','cymbals']
const bound=(x,min,max,fallback=0)=>Number.isFinite(x)?Math.max(min,Math.min(max,Math.round(x*10)/10)):fallback
export function normalizeMix(data){
  const mix={}
  for(const id of strips){
    const p=data?.[id],master=id==='master'
    mix[id]={
      db:bound(p?.db,-60,6),pan:bound(p?.pan,-100,100),
      low:bound(p?.low,-12,12),mid:bound(p?.mid,-12,12),high:bound(p?.high,-12,12),
      comp:bound(p?.comp,0,100,master?50:0),reverb:bound(p?.reverb,0,60),
      mute:p?.mute===true,solo:!master&&p?.solo===true
    }
    if(master)mix.master.limiter=bound(p?.limiter,-12,0)
  }
  for(const key of drums)mix.drums[key]=bound(data?.drums?.[key],-60,6)
  return mix
}
