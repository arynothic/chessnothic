export interface Bot {
  name: string
  rating: number
  style: string
  color: string
  /** Deepest search, in half-moves. */
  depth: number
  /** Candidate moves considered; higher plays less predictably. */
  variety: number
  /** Centipawns added to captures and checks when choosing between close moves. */
  aggression: number
  tier?: 'Beginner' | 'Casual' | 'Intermediate' | 'Club' | 'Advanced' | 'Master'
  tagline?: string
  avatarStyle?: string
  /** Longest think per move, in milliseconds. */
  budget?: number
  blunderRate?: number
  /** Plies of opening theory the bot knows. */
  bookDepth?: number
  openings?: readonly string[]
}

/** Ordered weakest to strongest. Ratings are targets, not measured against human players. */
export const bots: readonly Bot[] = [
  { name: 'Pip', rating: 250, tier: 'Beginner', style: 'Curious beginner', color: '#dba86f', avatarStyle: 'sprout', tagline: 'Every piece deserves an adventure.',
    depth: 1, variety: 7, aggression: 0, budget: 100, blunderRate: .4, bookDepth: 2, openings: ['Italian', 'Four Knights'] },
  { name: 'Atlas', rating: 600, tier: 'Casual', style: 'Balanced and curious', color: '#c2d997', avatarStyle: 'globe', tagline: 'Steady steps, wide horizons.',
    depth: 1, variety: 5, aggression: 0, budget: 150, blunderRate: .22, bookDepth: 4, openings: ['Italian', 'London'] },
  { name: 'Juno', rating: 850, tier: 'Casual', style: 'Cheerful opportunist', color: '#e3c667', avatarStyle: 'spark', tagline: 'Leave it hanging and I’ll take it.',
    depth: 2, variety: 5, aggression: 15, budget: 200, blunderRate: .15, bookDepth: 6, openings: ['Scotch', 'Scandinavian'] },
  { name: 'Ember', rating: 1100, tier: 'Intermediate', style: 'Tactical attacker', color: '#db9c88', avatarStyle: 'flame', tagline: 'Why defend when you can attack?',
    depth: 3, variety: 4, aggression: 35, budget: 300, blunderRate: .09, bookDepth: 8, openings: ['King’s Gambit', 'Evans', 'Dragon'] },
  { name: 'Milo', rating: 1350, tier: 'Intermediate', style: 'Stubborn defender', color: '#8fc7b5', avatarStyle: 'shield', tagline: 'You’ll have to earn every square.',
    depth: 4, variety: 3, aggression: -15, budget: 350, blunderRate: .055, bookDepth: 8, openings: ['Caro-Kann', 'Slav', 'London'] },
  { name: 'Vesper', rating: 1600, tier: 'Club', style: 'Patient strategist', color: '#b8a6d5', avatarStyle: 'moon', tagline: 'Small advantages, quietly collected.',
    depth: 5, variety: 3, aggression: -6, budget: 450, blunderRate: .03, bookDepth: 10, openings: ['Catalan', 'Queen’s Gambit', 'Nimzo-Indian'] },
  { name: 'Sable', rating: 1800, tier: 'Club', style: 'Counterattacking trickster', color: '#d18fb4', avatarStyle: 'mask', tagline: 'Go ahead, overextend.',
    depth: 6, variety: 2, aggression: 20, budget: 550, blunderRate: .015, bookDepth: 12, openings: ['Najdorf', 'King’s Indian', 'Benko'] },
  { name: 'Orion', rating: 2000, tier: 'Advanced', style: 'Sharp and precise', color: '#9fbed9', avatarStyle: 'star', tagline: 'I aim before I move.',
    depth: 8, variety: 2, aggression: 6, budget: 700, bookDepth: 14, openings: ['Ruy Lopez', 'Sveshnikov', 'Grünfeld'] },
  { name: 'Thorne', rating: 2200, tier: 'Advanced', style: 'Relentless grinder', color: '#a3ad78', avatarStyle: 'thorn', tagline: 'The endgame starts on move one.',
    depth: 10, variety: 1, aggression: 0, budget: 850, bookDepth: 16, openings: ['Berlin', 'Exchange', 'Queen’s Gambit Declined'] },
  { name: 'Nyx', rating: 2400, tier: 'Master', style: 'Unforgiving master', color: '#8c93c9', avatarStyle: 'crown', tagline: 'One mistake is all I need.',
    depth: 40, variety: 1, aggression: 0, budget: 1100, bookDepth: 18 },
]
