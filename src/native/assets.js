// 页面被双击打开时运行在 file:// 上，浏览器不允许它 fetch 同级的文件。
// tools/bundle-single.mjs 会把模型和谱面写进文档里的 <script data-asset>，
// 于是同一套载入代码既能读内嵌数据，也能读服务器上的普通文件。
const embedded=new Map(
  [...document.querySelectorAll('script[data-asset]')].map(node=>[node.dataset.asset,node.textContent]))

export async function loadJson(path){
  const text=embedded.get(path)
  if(text!=null)return JSON.parse(text)
  const res=await fetch(path)
  if(!res.ok)throw Error('无法载入 '+path+'：'+res.status)
  return res.json()
}

export async function loadBytes(path){
  const base64=embedded.get(path)
  if(base64!=null){
    const raw=atob(base64),bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    return bytes.buffer
  }
  const res=await fetch(path)
  if(!res.ok)throw Error('无法载入 '+path+'：'+res.status)
  return res.arrayBuffer()
}
