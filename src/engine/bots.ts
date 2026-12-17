export const bots = [
  { name: 'Pip', rating: 400, style: 'Curious beginner', color: '#dba86f', depth: 1, variety: 7, aggression: 0 },
  { name: 'Atlas', rating: 900, style: 'Balanced and curious', color: '#c2d997', depth: 2, variety: 3, aggression: 0 },
  { name: 'Ember', rating: 1400, style: 'Tactical attacker', color: '#db9c88', depth: 3, variety: 2, aggression: 13 },
  { name: 'Vesper', rating: 1900, style: 'Patient strategist', color: '#b8a6d5', depth: 4, variety: 1, aggression: -6 },
  { name: 'Orion', rating: 2200, style: 'Sharp and precise', color: '#9fbed9', depth: 5, variety: 1, aggression: 6 },
] as const
export type Bot = (typeof bots)[number]
