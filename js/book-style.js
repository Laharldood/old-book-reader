// CSS injected into each book section (an iframe on a blob: URL, so font URLs must be absolute).
// !important wins over the publisher's own colors, fonts and backgrounds.
export const bookCSS = (fontSizePx, fontBase) => `
@font-face { font-family: "OpenDyslexic"; src: url("${fontBase}OpenDyslexic-Regular.woff2"); }
@font-face { font-family: "OpenDyslexic"; font-style: italic; src: url("${fontBase}OpenDyslexic-Italic.woff2"); }
@font-face { font-family: "OpenDyslexic"; font-weight: bold; src: url("${fontBase}OpenDyslexic-Bold.woff2"); }
@font-face { font-family: "OpenDyslexic"; font-weight: bold; font-style: italic; src: url("${fontBase}OpenDyslexic-BoldItalic.woff2"); }
@font-face { font-family: "UnifrakturMaguntia"; src: url("${fontBase}UnifrakturMaguntia-Book.ttf"); }
html, body {
  background: transparent !important;
  color: #2b1d0e !important;
  font-family: "OpenDyslexic", sans-serif !important;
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
