import { Vector3 } from 'three'
export const v = (x=0,y=0,z=0) => new Vector3(x,y,z)
export const digits = ['index','middle','ring','pinky','thumb']
export const clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x))
export const mix = (a,b,t) => a+(b-a)*t
export const step = (a,b,x) => { const t=clamp((x-a)/(b-a)); return t*t*(3-2*t) }
