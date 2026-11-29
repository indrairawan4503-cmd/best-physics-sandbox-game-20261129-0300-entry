// parts.js — the build catalogue: every part the player can place, its cost,
// strength and look. Original names, drawn in code, no external assets.

export const PARTS = {
  wood: {
    id: 'wood', key: '1', name: 'Timber Beam', short: 'WOOD',
    cost: 10, kind: 'beam', strength: 0.07,
    width: 7, color: '#b07a3f', dark: '#7d5527', light: '#d9a55f',
    blurb: 'Cheap pine beam. Bends, then snaps.',
  },
  steel: {
    id: 'steel', key: '2', name: 'Steel Beam', short: 'STEEL',
    cost: 25, kind: 'beam', strength: 0.16,
    width: 6, color: '#8fa3b8', dark: '#5d7086', light: '#c8d6e5',
    blurb: 'Strong and stiff, but pricey.',
  },
  cable: {
    id: 'cable', key: '3', name: 'Steel Cable', short: 'CABLE',
    cost: 8, kind: 'cable', strength: 0.14,
    width: 2, color: '#e8e8e8', dark: '#9aa4ad', light: '#ffffff',
    blurb: 'Pulls only — great for suspension.',
  },
  joint: {
    id: 'joint', key: '4', name: 'Joint Bolt', short: 'JOINT',
    cost: 5, kind: 'joint', strength: 0,
    width: 0, color: '#ffd23f', dark: '#b8912a', light: '#ffe98a',
    blurb: 'A bolt where beams meet.',
  },
  eraser: {
    id: 'eraser', key: '5', name: 'Wrecking Ball', short: 'ERASE',
    cost: 0, kind: 'eraser', strength: 0,
    width: 0, color: '#ff5d5d', dark: '#a83232', light: '#ff9a9a',
    blurb: 'Remove a beam or joint (half refund).',
  },
};

export const TOOL_ORDER = ['wood', 'steel', 'cable', 'joint', 'eraser'];

// Cost of one beam: base price per 40px of length, rounded up.
export function beamCost(part, lengthPx) {
  const units = Math.max(1, Math.ceil(lengthPx / 40));
  return part.cost * units;
}

export const VEHICLES = {
  cart: {
    id: 'cart', name: 'Garden Cart', weight: 'light',
    body: '#e4572e', load: 1, engine: 520, topSpeed: 260,
    blurb: 'A light cart. Any bridge holds it.',
  },
  truck: {
    id: 'truck', name: 'Delivery Truck', weight: 'medium',
    body: '#2e86e4', load: 2, engine: 640, topSpeed: 300,
    blurb: 'The standard load test.',
  },
  heavy: {
    id: 'heavy', name: 'Ore Hauler', weight: 'HEAVY',
    body: '#7a4fd0', load: 3.4, engine: 700, topSpeed: 260,
    blurb: 'A fully loaded ore hauler. Respect it.',
  },
};
