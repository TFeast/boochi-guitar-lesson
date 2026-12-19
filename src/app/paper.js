// Minimal 2D helpers in the lesson sheet's own coordinate space, so tab.js can
// draw into a canvas of any size without carrying the video compositor.
export function paper(c) {
  c.lineJoin = 'round'; c.lineCap = 'round'
  const font = (size, weight, number) =>
    weight + ' ' + size + 'px ' + (number ? 'Arial,' : '') + '"Microsoft YaHei","Noto Sans SC",sans-serif'
  return {
    c,
    box(x, y, w, h, color, r = 0) {
      c.fillStyle = color
      if (!r) c.fillRect(x, y, w, h)
      else { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
    },
    line(x, y, x2, y2, color, w = 2) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.lineWidth = w; c.strokeStyle = color; c.stroke()
    },
    text(str, x, y, size, color, align = 'left', weight = 600, number = false, limit) {
      c.textAlign = align; c.textBaseline = 'middle'
      c.font = font(size, weight, number)
      c.fillStyle = color
      if (limit) c.fillText(str, x, y, limit); else c.fillText(str, x, y)
    }
  }
}

const ink = '#191829', tint = '#fffaf3'

// Fret numbers are projected from the 3D scene every frame, so they have to be
// painted on a transparent canvas above it rather than inside the sheet.
export function overlay(c, width, height, marks, layout = null) {
  c.clearRect(0, 0, width, height)
  const inset = layout?.inset
  for (const [fret, x, y] of marks) {
    if (inset && x > inset.x && x < inset.x + inset.w && y > inset.y && y < inset.y + inset.h) continue
    const w = fret > 9 ? 34 : 26
    c.fillStyle = '#161525d9'
    c.beginPath(); c.roundRect(x - w / 2, y - 24, w, 27, 6); c.fill()
    c.fillStyle = tint
    c.font = '700 ' + (fret > 9 ? 19 : 17) + 'px Arial, sans-serif'
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(String(fret), x, y - 10)
  }
  if (!inset) return
  // The rail is a separate panel, so it keeps the printed rule the lesson used.
  c.fillStyle = ink
  c.fillRect(inset.x - 2, 0, 4, height)
  c.strokeStyle = ink; c.lineWidth = 2
  c.strokeRect(inset.x + 1, inset.y + 1, inset.w - 2, inset.h - 2)
}
