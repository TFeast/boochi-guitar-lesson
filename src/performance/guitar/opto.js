// Opto-like feed-forward compressor. Both dry and wet are computed on the
// same sample. In 1 is the guitar pickup, never the stage or a microphone.
// The internal implementation is independent of any manufacturer's DSP.
const processor=`
class GuitarOpto extends AudioWorkletProcessor {
  static get parameterDescriptors(){
    return [['threshold',-40],['ratio',4],['attack',15],['release',400],
      ['makeup',8],['mix',0]].map(([name,defaultValue])=>({name,defaultValue,automationRate:'k-rate'}))
  }
  constructor(){
    super()
    this.power=1e-12;this.reduction=0;this.count=0
  }
  process(inputs,outputs,p){
    const y=outputs[0][0],x=inputs[0][0],side=inputs[1][0]||x
    if(!x||!side){
      this.reduction=0;this.power=1e-12
      return true
    }
    const mix=p.mix[0]/100,makeup=p.makeup[0]
    if(mix<=.00001){y.set(x);return true}
    const threshold=p.threshold[0],slope=1-1/Math.max(1,p.ratio[0])
    const attack=Math.exp(-1000/(sampleRate*p.attack[0]))
    const release=Math.exp(-1000/(sampleRate*p.release[0]))
    const smooth=Math.exp(-1000/(sampleRate*2.5))
    let power=this.power,reduction=this.reduction
    for(let i=0;i<x.length;i++){
      power=smooth*power+(1-smooth)*side[i]*side[i]
      const over=10*Math.log10(power+1e-12)-threshold
      const target=slope*(over<-3?0:over>3?over:(over+3)*(over+3)/12)
      const a=target>reduction?attack:release
      reduction=target+a*(reduction-target)
      y[i]=x[i]*(1-mix+mix*Math.pow(10,(makeup-reduction)*.05))
    }
    this.power=power;this.reduction=reduction
    if((this.count+=x.length)>=sampleRate/20){
      this.port.postMessage(reduction);this.count=0
    }
    return true
  }
}
registerProcessor('guitar-opto',GuitarOpto)
`
const ready=new WeakSet(),jobs=new WeakMap()
export function prepareOpto(ctx){
  if(!ctx.audioWorklet)return Promise.resolve()
  if(!jobs.has(ctx)){
    // Chrome rejects blob:null worklets in offline file:// documents.
    const url='data:text/javascript;charset=utf-8,'+encodeURIComponent(processor)
    const job=ctx.audioWorklet.addModule(url)
      .then(()=>ready.add(ctx))
      .catch(()=>false)
    jobs.set(ctx,job)
  }
  return jobs.get(ctx)
}
export function opto(ctx){
  if(!ready.has(ctx))return null
  return new AudioWorkletNode(ctx,'guitar-opto',{
    numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'
  })
}
