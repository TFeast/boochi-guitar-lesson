// 产出单个 HTML：双击就能在任何电脑上打开，不需要 Node、不需要本地服务器。
// file:// 页面不能 fetch 同级文件，所以三种素材都得进文档：采样由 Vite 直接
// 内联成 data URI（vite.config.js 的 single 模式），体积最大的模型和两份谱面
// 数据由这里贴在运行脚本前面，交给 src/native/assets.js 读取。
import { build } from 'vite'
import { readFileSync, writeFileSync, rmSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'dist-single')
const page = join(out, 'index.html')
const target = join(out, 'boochi-guitar-lesson.html')
// 键名要和代码里请求的路径一致（src/app/main.js、src/lesson/stage.js）。
const payloads = [['assets/bocchi.bin', 'bin'], ['data/tab.json', 'json'], ['data/score.json', 'json']]

// script 元素里的文本在第一个结束标签处截断，所以贴进去之前先确认没有这种序列。
function guard(text, what) {
  if (text.toLowerCase().includes('</script')) throw Error(what + ' 里出现 </script，无法贴进文档')
  return text
}
function payload(path, kind) {
  const file = join(root, 'public', path)
  return guard(kind === 'bin' ? readFileSync(file).toString('base64') : readFileSync(file, 'utf8').replaceAll('</', '<\\/'), path)
}

await build({ configFile: join(root, 'vite.config.js'), mode: 'single' })

const html = readFileSync(page, 'utf8')
const jsTag = html.match(/<script type="module"[^>]*src="([^"]+)"><\/script>/)
const cssTag = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)">/)
if (!jsTag || !cssTag) throw Error('构建产物的页面结构和预期不符')
const js = readFileSync(join(out, jsTag[1]), 'utf8')
const css = readFileSync(join(out, cssTag[1]), 'utf8')
if (css.toLowerCase().includes('</style')) throw Error('样式里出现 </style，无法贴进文档')

// 用函数形式替换：素材文本里的 $& 之类否则会被当成替换占位符。
const paste = payloads.map(([path, kind]) =>
  `<script type="application/octet-stream" data-asset="${path}">${payload(path, kind)}</script>`).join('\n')
let single = html
  .replace(cssTag[0], () => '<style>' + css + '</style>')
  .replace(jsTag[0], '')
  .replace('</body>', () => paste + '\n<script type="module">\n' + guard(js, '运行脚本') + '\n</script>\n</body>')
if (single.match(/ (?:src|href)="\.\/[^"]+"/)) throw Error('页面里还有没贴进来的外部引用')

writeFileSync(target, single)
rmSync(page, { force: true })
rmSync(join(out, 'assets'), { recursive: true, force: true })

console.log('单文件页面：' + target)
for (const [path] of payloads) console.log('  ' + path + ' → ' + (statSync(join(root, 'public', path)).size / 1048576).toFixed(1) + ' MB')
console.log('  合计 ' + (statSync(target).size / 1048576).toFixed(1) + ' MB')
