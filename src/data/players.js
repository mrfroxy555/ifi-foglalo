// Ifi Foglaló — Csapattagok, Host és fix csapatdefiníciók

export const HOST_PROFILE = {
  id: 'tamas',
  name: 'Tamás',
  avatar: '/avatars/tamas1.png',
};

export const DEFAULT_PLAYERS = [
  { id: 'abel', name: 'Ábel', avatar: '/avatars/abel1.png' },
  { id: 'beni', name: 'Beni', avatar: '/avatars/beni1.png' },
  { id: 'endi', name: 'Endi', avatar: '/avatars/endi1.png' },
  { id: 'eszter', name: 'Eszter', avatar: '/avatars/eszter1.png' },
  { id: 'heni', name: 'Heni', avatar: '/avatars/heni1.png' },
  { id: 'johi', name: 'Johi', avatar: '/avatars/johi1.png' },
  { id: 'kincso', name: 'Kincső', avatar: '/avatars/kincso1.png' },
  { id: 'kristof', name: 'Kristóf', avatar: '/avatars/kristof1.png' },
  { id: 'sami', name: 'Sami', avatar: '/avatars/sami1.png' },
  { id: 'samu', name: 'Samu', avatar: '/avatars/samu1.png' },
  { id: 'sandor', name: 'Sándor', avatar: '/avatars/sandor1.png' },
  { id: 'sara', name: 'Sára', avatar: '/avatars/sara1.png' },
];

export const TEAM_DEFS = [
  {
    id: 'red',
    defaultName: 'Piros Csapat',
    label: 'Piros',
    fill: '#ef4444',
    fillDark: '#b91c1c',
    fillSoft: 'rgba(239, 68, 68, 0.2)',
    stroke: '#fca5a5',
    badgeClass: 'bg-red-500',
    textClass: 'text-red-400',
    borderClass: 'border-red-500',
  },
  {
    id: 'blue',
    defaultName: 'Kék Csapat',
    label: 'Kék',
    fill: '#3b82f6',
    fillDark: '#1d4ed8',
    fillSoft: 'rgba(59, 130, 246, 0.2)',
    stroke: '#93c5fd',
    badgeClass: 'bg-blue-500',
    textClass: 'text-blue-400',
    borderClass: 'border-blue-500',
  },
  {
    id: 'green',
    defaultName: 'Zöld Csapat',
    label: 'Zöld',
    fill: '#22c55e',
    fillDark: '#15803d',
    fillSoft: 'rgba(34, 197, 94, 0.2)',
    stroke: '#86efac',
    badgeClass: 'bg-emerald-500',
    textClass: 'text-emerald-400',
    borderClass: 'border-emerald-500',
  },
];

export const TEAM_BY_ID = Object.fromEntries(TEAM_DEFS.map((t) => [t.id, t]));
