export interface BoardPalette {
  name: string
  light: string
  dark: string
  /** Translucent wash over the squares of the last move. */
  highlight: string
  /** Selection, drop target and focus accents drawn on the board. */
  ring: string
  /** Coordinate ink, measured at 4.5:1 or better on plain and highlighted squares. */
  inkOnLight: string
  inkOnDark: string
  /** Frame around the playing surface. */
  bezel: string
  grain?: boolean
}

export const boardThemes = {
  graphite: { name: 'Obsidian', light: '#b5bece', dark: '#5c6880', highlight: '#8f6fd66b', ring: '#e9deff', inkOnLight: '#262c3a', inkOnDark: '#ffffff', bezel: '#23252f' },
  emerald: { name: 'Emerald', light: '#ecedd4', dark: '#739654', highlight: '#f4e64d80', ring: '#fffbd0', inkOnLight: '#3a5322', inkOnDark: '#14200a', bezel: '#26301f' },
  walnut: { name: 'Walnut', light: '#ecd3aa', dark: '#ab7850', highlight: '#f2bd3f73', ring: '#fff0c9', inkOnLight: '#5b3517', inkOnDark: '#211003', bezel: '#3a2619', grain: true },
  slate: { name: 'Slate', light: '#dde4eb', dark: '#6d8297', highlight: '#5fc3e96b', ring: '#e2f6ff', inkOnLight: '#2b3c4c', inkOnDark: '#0a131b', bezel: '#262e37' },
  moss: { name: 'Moss', light: '#dedcc2', dark: '#7a8261', highlight: '#c9d65580', ring: '#f8fbd2', inkOnLight: '#3d4329', inkOnDark: '#12150a', bezel: '#292c20' },
  midnight: { name: 'Midnight', light: '#a9bad8', dark: '#486593', highlight: '#2f8fd05c', ring: '#d9ecff', inkOnLight: '#142446', inkOnDark: '#ffffff', bezel: '#17223a' },
} as const satisfies Record<string, BoardPalette>
export type BoardTheme = keyof typeof boardThemes
