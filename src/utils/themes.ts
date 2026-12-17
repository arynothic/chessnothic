export const boardThemes = {
  graphite: { name: 'Graphite', light: '#b5bece', dark: '#5c6880' },
  moss: { name: 'Moss', light: '#e8e4cb', dark: '#789065' },
  walnut: { name: 'Walnut', light: '#eed5ad', dark: '#9b6b50' },
  slate: { name: 'Slate', light: '#dde4eb', dark: '#687d92' },
}
export type BoardTheme = keyof typeof boardThemes
