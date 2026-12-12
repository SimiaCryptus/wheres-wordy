export default {
  project: "Where's Wordo",

  output: {
    css: 'tokens.css',
    manifest: 'themes.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['attribute', 'class'],
    defaultTheme: 'mainMenu',
    fallback: false,
  },

  pcad: `space oklab
units none deg
gamut srgb

var canvasL     = 0.24  locked
var canvasC     = 0.06  locked
var canvasH     = 260   locked
var brandL      = 0.74  locked
var brandC      = 0.16  locked
var brandH      = 25    locked
var stepL       = 0.06  locked
var hoverStepL  = 0.06  locked
var textL       = 0.94  locked
var mutedL      = 0.80  locked
var borderL     = 0.64  locked
var onAccentL   = 0.16  locked
var accentC     = 0.15  locked

point readingGray at oklch(88% 0.03 260)   orientation
point dangerRef   at oklch(74% 0.17 25)    orientation
point warningRef  at oklch(80% 0.15 82)    orientation
point successRef  at oklch(78% 0.15 148)   orientation

point canvas      at oklch(24% 0.06 260)   derived
point brand       at oklch(74% 0.16 25)    derived
point surface1    at oklch(30% 0.06 268)   derived
point surface2    at oklch(36% 0.06 276)   derived
point text        at oklch(94% 0.03 260)   derived
point textMuted   at oklch(80% 0.03 260)   derived
point border      at oklch(64% 0.10 25)    derived
point brandHover  at oklch(80% 0.14 25)    derived
point onAccent    at oklch(16% 0.02 260)   derived
point link        at oklch(74% 0.16 25)    derived
point accent      at oklch(74% 0.15 210)   derived
point warning     at oklch(78% 0.15 82)    derived
point danger      at oklch(74% 0.17 25)    derived
point success     at oklch(78% 0.15 148)   derived

L canvas = canvasL weight 0.6
C canvas = canvasC weight 6
H canvas = canvasH weight 5
L brand  = brandL  weight 0.6
C brand  = brandC  weight 4
H brand  = brandH  weight 5

gamut canvas     <= 0 weight 30
gamut brand      <= 0 weight 30
gamut surface1   <= 0 weight 30
gamut surface2   <= 0 weight 30
gamut text       <= 0 weight 30
gamut textMuted  <= 0 weight 30
gamut border     <= 0 weight 30
gamut brandHover <= 0 weight 30
gamut onAccent   <= 0 weight 30
gamut link       <= 0 weight 30
gamut accent     <= 0 weight 30
gamut warning    <= 0 weight 30
gamut danger     <= 0 weight 30
gamut success    <= 0 weight 30

dL canvas surface1   = stepL weight 2.5
dL surface1 surface2 = stepL weight 2.5
distance canvas surface1   >= 0.045 weight 5
distance surface1 surface2 >= 0.045 weight 5
dH canvas surface1   = 8 weight 0.5
dH surface1 surface2 = 8 weight 0.5
lock C canvas surface1 surface2 weight 1.2

lock H readingGray text textMuted
lock C readingGray text textMuted weight 1.5
L text = textL weight 0.3
L textMuted = mutedL weight 0.3
contrast text canvas        >= 7   weight 5
contrast text surface1      >= 5.5 weight 4
contrast text surface2      >= 4.5 weight 4
contrast textMuted canvas   >= 4.5 weight 4
contrast textMuted surface1 >= 4   weight 3
contrast textMuted surface2 >= 3.5 weight 3

lock H brand border weight 1.2
C border = 0.10 weight 1.5
L border = borderL weight 0.3
contrast border canvas >= 3 weight 3

contrast brand canvas >= 4.5 weight 4
lock H brand brandHover weight 2
dL brand brandHover = hoverStepL weight 1.2
C brandHover = 0.14 weight 1.2
contrast brandHover canvas >= 4.5 weight 4

lock H readingGray onAccent weight 0.5
C onAccent = 0.025 weight 1.5
L onAccent = onAccentL weight 0.4
contrast onAccent brand  >= 4.5 weight 5
contrast onAccent accent >= 4.5 weight 4

lock H brand link
lock L brand link weight 0.5
lock C brand link weight 0.5
contrast link canvas   >= 4.5 weight 4
contrast link surface1 >= 4   weight 3

dH brand accent = 175
lock L brand accent weight 0.5
C accent = accentC weight 2
contrast accent canvas >= 4.5 weight 4

lock H warningRef warning
lock L brand warning weight 0.5
C warning = 0.15 weight 2
contrast warning canvas >= 4.5 weight 4

lock H dangerRef danger
lock L brand danger weight 0.5
C danger = 0.16 weight 2
contrast danger canvas >= 4.5 weight 4

lock H successRef success
lock L brand success weight 0.5
C success = 0.15 weight 2
contrast success canvas >= 4.5 weight 4

theme mainMenu {
  var canvasL = 0.23
  var canvasC = 0.06
  var canvasH = 262
  var brandL  = 0.76
  var brandC  = 0.16
  var brandH  = 252
  canvas      at oklch(23% 0.06 262)
  brand       at oklch(76% 0.16 252)
  readingGray at oklch(90% 0.03 260)
  surface1    at oklch(29% 0.06 270)
  surface2    at oklch(35% 0.06 278)
  text        at oklch(95% 0.03 260)
  textMuted   at oklch(80% 0.03 260)
  border      at oklch(64% 0.10 252)
  brandHover  at oklch(82% 0.14 252)
  onAccent    at oklch(16% 0.025 260)
  link        at oklch(76% 0.16 252)
  accent      at oklch(76% 0.15 67)
}

theme newGame {
  var canvasL    = 0.94
  var canvasC    = 0.025
  var canvasH    = 245
  var brandL     = 0.44
  var brandC     = 0.17
  var brandH     = 260
  var stepL      = -0.055
  var hoverStepL = -0.055
  var textL      = 0.18
  var mutedL     = 0.36
  var borderL    = 0.48
  var onAccentL  = 0.97
  canvas      at oklch(94% 0.025 245)
  brand       at oklch(44% 0.17 260)
  readingGray at oklch(22% 0.03 255)
  warningRef  at oklch(45% 0.14 75)
  dangerRef   at oklch(46% 0.17 25)
  successRef  at oklch(44% 0.15 148)
  surface1    at oklch(88.5% 0.025 253)
  surface2    at oklch(83% 0.025 261)
  text        at oklch(18% 0.03 255)
  textMuted   at oklch(36% 0.03 255)
  border      at oklch(48% 0.10 260)
  brandHover  at oklch(38.5% 0.14 260)
  onAccent    at oklch(97% 0.02 255)
  link        at oklch(44% 0.17 260)
  accent      at oklch(44% 0.15 75)
  warning     at oklch(44% 0.14 75)
  danger      at oklch(44% 0.17 25)
  success     at oklch(44% 0.15 148)
}

theme hardcoreMode {
  var canvasL = 0.15
  var canvasC = 0.015
  var canvasH = 260
  var brandL  = 0.84
  var brandC  = 0.17
  var brandH  = 86
  var stepL   = 0.065
  var textL   = 0.98
  var mutedL  = 0.86
  var borderL = 0.74
  canvas      at oklch(15% 0.015 260)
  brand       at oklch(84% 0.17 86)
  readingGray at oklch(95% 0.01 260)
  surface1    at oklch(21.5% 0.015 268)
  surface2    at oklch(28% 0.015 276)
  text        at oklch(98% 0.01 260)
  textMuted   at oklch(86% 0.01 260)
  border      at oklch(74% 0.10 86)
  brandHover  at oklch(90% 0.14 86)
  onAccent    at oklch(14% 0.015 260)
  link        at oklch(84% 0.17 86)
  accent      at oklch(84% 0.15 261)
}

theme synthwave {
  var canvasL = 0.25
  var canvasC = 0.12
  var canvasH = 305
  var brandL  = 0.78
  var brandC  = 0.17
  var brandH  = 340
  canvas      at oklch(25% 0.12 305)
  brand       at oklch(78% 0.17 340)
  readingGray at oklch(88% 0.035 315)
  surface1    at oklch(31% 0.12 313)
  surface2    at oklch(37% 0.12 321)
  text        at oklch(94% 0.035 315)
  textMuted   at oklch(80% 0.035 315)
  border      at oklch(66% 0.10 340)
  brandHover  at oklch(84% 0.14 340)
  onAccent    at oklch(16% 0.025 315)
  link        at oklch(78% 0.17 340)
  accent      at oklch(78% 0.15 155)
}

theme hydroZone {
  var canvasL = 0.23
  var canvasC = 0.08
  var canvasH = 228
  var brandL  = 0.78
  var brandC  = 0.15
  var brandH  = 200
  canvas      at oklch(23% 0.08 228)
  brand       at oklch(78% 0.15 200)
  readingGray at oklch(89% 0.03 220)
  surface1    at oklch(29% 0.08 236)
  surface2    at oklch(35% 0.08 244)
  text        at oklch(95% 0.03 220)
  textMuted   at oklch(80% 0.03 220)
  border      at oklch(66% 0.10 200)
  brandHover  at oklch(84% 0.14 200)
  onAccent    at oklch(16% 0.025 220)
  link        at oklch(78% 0.15 200)
  accent      at oklch(78% 0.15 15)
}

theme jungleBiome {
  var canvasL = 0.23
  var canvasC = 0.07
  var canvasH = 152
  var brandL  = 0.78
  var brandC  = 0.16
  var brandH  = 138
  canvas      at oklch(23% 0.07 152)
  brand       at oklch(78% 0.16 138)
  readingGray at oklch(90% 0.03 148)
  surface1    at oklch(29% 0.07 160)
  surface2    at oklch(35% 0.07 168)
  text        at oklch(95% 0.03 148)
  textMuted   at oklch(80% 0.03 148)
  border      at oklch(66% 0.10 138)
  brandHover  at oklch(84% 0.14 138)
  onAccent    at oklch(16% 0.025 148)
  link        at oklch(78% 0.16 138)
  accent      at oklch(78% 0.15 313)
}

theme questLog {
  var canvasL    = 0.92
  var canvasC    = 0.045
  var canvasH    = 78
  var brandL     = 0.44
  var brandC     = 0.15
  var brandH     = 34
  var stepL      = -0.055
  var hoverStepL = -0.055
  var textL      = 0.20
  var mutedL     = 0.38
  var borderL    = 0.48
  var onAccentL  = 0.97
  canvas      at oklch(92% 0.045 78)
  brand       at oklch(44% 0.15 34)
  readingGray at oklch(24% 0.035 65)
  warningRef  at oklch(44% 0.14 78)
  dangerRef   at oklch(45% 0.17 25)
  successRef  at oklch(43% 0.14 148)
  surface1    at oklch(86.5% 0.045 86)
  surface2    at oklch(81% 0.045 94)
  text        at oklch(20% 0.035 65)
  textMuted   at oklch(38% 0.035 65)
  border      at oklch(48% 0.10 34)
  brandHover  at oklch(38.5% 0.14 34)
  onAccent    at oklch(97% 0.02 75)
  link        at oklch(44% 0.15 34)
  accent      at oklch(44% 0.15 209)
  warning     at oklch(44% 0.14 78)
  danger      at oklch(45% 0.17 25)
  success     at oklch(43% 0.14 148)
}

theme powerUp {
  var canvasL    = 0.93
  var canvasC    = 0.045
  var canvasH    = 152
  var brandL     = 0.43
  var brandC     = 0.16
  var brandH     = 350
  var stepL      = -0.055
  var hoverStepL = -0.055
  var textL      = 0.19
  var mutedL     = 0.37
  var borderL    = 0.48
  var onAccentL  = 0.97
  canvas      at oklch(93% 0.045 152)
  brand       at oklch(43% 0.16 350)
  readingGray at oklch(22% 0.03 152)
  warningRef  at oklch(45% 0.14 78)
  dangerRef   at oklch(46% 0.17 25)
  successRef  at oklch(43% 0.14 148)
  surface1    at oklch(87.5% 0.045 160)
  surface2    at oklch(82% 0.045 168)
  text        at oklch(19% 0.03 152)
  textMuted   at oklch(37% 0.03 152)
  border      at oklch(48% 0.10 350)
  brandHover  at oklch(37.5% 0.14 350)
  onAccent    at oklch(97% 0.02 152)
  link        at oklch(43% 0.16 350)
  accent      at oklch(43% 0.15 165)
  warning     at oklch(45% 0.14 78)
  danger      at oklch(46% 0.17 25)
  success     at oklch(43% 0.14 148)
}

theme storybook {
  # Signature Tier C Theme: Warm Where's-Waldo illustrated book paper & crimson/cobalt ink
  var canvasL    = 0.95
  var canvasC    = 0.03
  var canvasH    = 85
  var brandL     = 0.46
  var brandC     = 0.18
  var brandH     = 26
  var stepL      = -0.055
  var hoverStepL = -0.055
  var textL      = 0.18
  var mutedL     = 0.37
  var borderL    = 0.48
  var onAccentL  = 0.98
  canvas      at oklch(95% 0.03 85)
  brand       at oklch(46% 0.18 26)
  readingGray at oklch(21% 0.025 255)
  warningRef  at oklch(46% 0.14 78)
  dangerRef   at oklch(46% 0.18 25)
  successRef  at oklch(44% 0.14 148)
  surface1    at oklch(89.5% 0.03 93)
  surface2    at oklch(84% 0.03 101)
  text        at oklch(18% 0.025 255)
  textMuted   at oklch(37% 0.025 255)
  border      at oklch(48% 0.10 26)
  brandHover  at oklch(40.5% 0.14 26)
  onAccent    at oklch(98% 0.015 85)
  link        at oklch(46% 0.18 26)
  accent      at oklch(46% 0.15 201)
  warning     at oklch(46% 0.14 78)
  danger      at oklch(46% 0.18 25)
  success     at oklch(44% 0.14 148)
}
`,
};
