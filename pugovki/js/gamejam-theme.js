/**
 * Contest theme «Лопай пуговки».
 *
 * The brandbook palette is applied to the shared bubble colours only on the
 * contest page: `gamejam-main.js` imports this module and calls
 * `applyBubbleTheme()` before creating the renderer. The main game never
 * imports this file, so Pikabu / VK Play / RuStore builds are untouched.
 */

export const BRAND = Object.freeze({
  navy: '#1F2742',
  violet: '#6260C6',
  lavender: '#D2D0FF',
  lavenderBg: '#E9E8FF',
  coral: '#E8623E',
  coralDark: '#C94B2E',
  sand: '#FFF4DF',
  cream: '#FFFDF7',
  yellow: '#FED78C',
  white: '#FFFFFF',
});

/**
 * Six button colours. They keep the original ids (`red`, `blue`, ...) because
 * the engine and level palettes address colours by id, but the tones are tuned
 * for a warm light background instead of the original deep-blue field.
 */
export const BUTTON_THEME = Object.freeze({
  red: { base: '#E8455E', light: '#FFD1D8', dark: '#A61F35', deep: '#5C0F1D', glow: '#FF7A8C' },
  blue: { base: '#3B72D9', light: '#CFE0FF', dark: '#1C469E', deep: '#0B2457', glow: '#6F9BFF' },
  green: { base: '#2F9E5F', light: '#C3F3D5', dark: '#14713D', deep: '#063B1F', glow: '#5FD68C' },
  yellow: { base: '#E3A91F', light: '#FFF0B8', dark: '#A06F00', deep: '#523900', glow: '#FFD25C' },
  purple: { base: '#8A5CD6', light: '#E1D0FF', dark: '#5A31A8', deep: '#2C1457', glow: '#B58CFF' },
  orange: { base: '#E87632', light: '#FFD7BC', dark: '#A94A12', deep: '#5A2606', glow: '#FFA36B' },
});

/** Mutate the shared colour records in place: the engine keeps using ids. */
export function applyBubbleTheme(colors) {
  for (const color of colors) {
    const theme = BUTTON_THEME[color.id];
    if (theme) Object.assign(color, theme);
  }
}

/** Colours used by the three contest rounds, in order. */
export const GAMEJAM_PALETTE = Object.freeze(['red', 'blue', 'green', 'yellow']);
