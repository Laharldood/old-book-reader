// Reading fonts, in the order the font button cycles through them.
export const FONTS = ['OpenDyslexic', 'Atkinson Hyperlegible', 'Lexend']
export const validFont = name => FONTS.includes(name) ? name : FONTS[0]
export const nextFont = name => FONTS[(FONTS.indexOf(name) + 1) % FONTS.length]

// Lexend has no italic files; the browser slants the upright ones.
const faces = (font, fontBase) => [['Regular', ''], ['Bold', 'font-weight: bold; '],
  ...(font === 'Lexend' ? [] : [['Italic', 'font-style: italic; '], ['BoldItalic', 'font-weight: bold; font-style: italic; ']])]
  .map(([file, style]) => `@font-face { font-family: "${font}"; ${style}src: url("${fontBase}${font.replaceAll(' ', '')}-${file}.woff2"); }`)
  .join('\n')

// CSS injected into each book section (an iframe on a blob: URL, so font URLs must be absolute).
// !important wins over the publisher's own colors, fonts and backgrounds.
export const bookCSS = (fontSizePx, fontBase, font = FONTS[0]) => `
${faces(font, fontBase)}
@font-face { font-family: "UnifrakturMaguntia"; src: url("${fontBase}UnifrakturMaguntia-Book.ttf"); }
html, body {
  background: transparent !important;
  color: #2b1d0e !important;
  font-family: "${font}", sans-serif !important;
  font-size: ${fontSizePx}px !important;
  line-height: 1.7 !important;
}
body * { color: inherit !important; background-color: transparent !important; font-family: inherit !important; }
p { text-align: left !important; hyphens: manual !important; }
pre, blockquote { white-space: pre-wrap !important; overflow-wrap: break-word !important; text-align: left !important; }
h1, h2, h3, h1 *, h2 *, h3 * {
  font-family: "UnifrakturMaguntia", serif !important;
  color: #8a1c14 !important;
  font-weight: normal !important;
  text-align: center !important;
}
:is(h1, h2, h3) + p::first-letter,
:is(h1, h2, h3) + div > p:first-child::first-letter {
  float: left;
  font-family: "UnifrakturMaguntia", serif;
  font-size: 3.2em;
  line-height: .8;
  margin: .08em .12em 0 0;
  padding: .08em .12em;
  color: #fff !important;
  background: #1f3f7a !important;
  border: 2px solid #c9a23a;
}
a { color: inherit !important; text-decoration-color: rgba(138, 28, 20, .5); }
img { mix-blend-mode: multiply; }
::selection { background: rgba(214, 170, 60, .35); }
`
