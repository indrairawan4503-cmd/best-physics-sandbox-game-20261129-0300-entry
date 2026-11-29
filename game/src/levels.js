// levels.js — 12 bridge challenges. Each one: a gap to span, a budget, a
// vehicle to carry, and weather that tries to break your work.

export const GRID = 40;
export const DECK_Y = 380;   // cliff-top height (canvas coords)
export const RIVER_Y = 620;  // water line — fall in and the run is over

export const CHALLENGES = [
  { id: 1,  name: 'First Span',        gap: 200, budget: 400,  vehicle: 'cart',  wind: 0,   quake: 0,   par: 6,  hint: 'Bridge the creek. Wood is enough.' },
  { id: 2,  name: 'Creek Crossing',    gap: 280, budget: 500,  vehicle: 'cart',  wind: 0,   quake: 0,   par: 8,  hint: 'Longer span — triangulate!' },
  { id: 3,  name: 'Truck Route',       gap: 320, budget: 650,  vehicle: 'truck', wind: 0,   quake: 0,   par: 10, hint: 'A delivery truck needs a real truss.' },
  { id: 4,  name: 'Windy Gulch',       gap: 320, budget: 700,  vehicle: 'truck', wind: 90,  quake: 0,   par: 12, hint: 'Crosswind pushes the truck sideways.' },
  { id: 5,  name: 'Heavy Haul',        gap: 360, budget: 900,  vehicle: 'heavy', wind: 0,   quake: 0,   par: 14, hint: 'The ore hauler snaps weak timber.' },
  { id: 6,  name: 'Suspension 101',    gap: 400, budget: 800,  vehicle: 'truck', wind: 60,  quake: 0,   par: 14, hint: 'Cables from high towers carry the deck.' },
  { id: 7,  name: 'Quake Valley',      gap: 360, budget: 900,  vehicle: 'truck', wind: 0,   quake: 140, par: 16, hint: 'The ground shakes — build flexible.' },
  { id: 8,  name: 'Double Deck',       gap: 440, budget: 1100, vehicle: 'truck', wind: 80,  quake: 0,   par: 18, hint: 'Two decks share the load.' },
  { id: 9,  name: 'Storm Pass',        gap: 440, budget: 1200, vehicle: 'heavy', wind: 160, quake: 0,   par: 20, hint: 'Gale force. Steel and cables only.' },
  { id: 10, name: 'The Big One',       gap: 520, budget: 1500, vehicle: 'heavy', wind: 100, quake: 90,  par: 24, hint: 'Wide, windy and shaking. Good luck.' },
  { id: 11, name: 'Canyon of Doom',    gap: 580, budget: 1700, vehicle: 'heavy', wind: 140, quake: 120, par: 28, hint: 'Nearly impossible. Nearly.' },
  { id: 12, name: 'Master Span',       gap: 640, budget: 2000, vehicle: 'heavy', wind: 180, quake: 160, par: 32, hint: 'The ultimate test of a bridgewright.' },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) || CHALLENGES[0];
}

// Gap is centred on the canvas: returns cliff edges for a challenge.
export function gapEdges(challenge) {
  const centre = 640;
  return { left: centre - challenge.gap / 2, right: centre + challenge.gap / 2 };
}

// Score for a finished run: leftover budget + speed + parts efficiency.
export function scoreRun(challenge, spent, seconds, beamsBroken) {
  const leftover = Math.max(0, challenge.budget - spent);
  const base = 500 + leftover * 2;
  const speedBonus = Math.max(0, Math.round((90 - seconds) * 8));
  const parBonus = Math.max(0, (challenge.par - beamsBroken)) * 10;
  return base + speedBonus + parBonus;
}
