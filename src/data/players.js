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
    fill: '#d14343',
    fillDark: '#8c2323',
    fillSoft: 'rgba(209, 67, 67, 0.14)',
    stroke: '#f2a1a1',
  },
  {
    id: 'blue',
    defaultName: 'Kék Csapat',
    label: 'Kék',
    fill: '#3474d4',
    fillDark: '#1d488f',
    fillSoft: 'rgba(52, 116, 212, 0.14)',
    stroke: '#9dc2f7',
  },
  {
    id: 'green',
    defaultName: 'Zöld Csapat',
    label: 'Zöld',
    fill: '#2b945d',
    fillDark: '#185e39',
    fillSoft: 'rgba(43, 148, 93, 0.14)',
    stroke: '#95deb6',
  },
];

export const TEAM_BY_ID = Object.fromEntries(TEAM_DEFS.map((t) => [t.id, t]));
