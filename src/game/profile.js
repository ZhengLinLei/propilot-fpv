// Pilot profile: lifetime flight statistics and achievements (saved in localStorage), with an
// in-game toast when an achievement unlocks.
const STORE = 'propilot.profile.v1';

export const ACHIEVEMENTS = [
  { id: 'liftoff', name: 'Lift-off', desc: 'Arm and take off for the first time', icon: '🛫' },
  { id: 'ton', name: 'The Ton', desc: 'Reach 100 km/h', icon: '💨' },
  { id: 'speed150', name: 'Rocket', desc: 'Reach 150 km/h', icon: '🚀' },
  { id: 'speed200', name: 'Speed Demon', desc: 'Reach 200 km/h', icon: '⚡' },
  { id: 'alt100', name: 'Cloud Scraper', desc: 'Climb 100 m above the ground', icon: '☁️' },
  { id: 'km1', name: 'First Kilometre', desc: 'Fly 1 km in total', icon: '📏' },
  { id: 'km25', name: 'Long Haul', desc: 'Fly 25 km in total', icon: '🗺️' },
  { id: 'min10', name: 'Getting Comfortable', desc: '10 minutes of flight time', icon: '⏱️' },
  { id: 'hour1', name: 'Seasoned Pilot', desc: '1 hour of flight time', icon: '🎖️' },
  { id: 'lap1', name: 'First Lap', desc: 'Complete a timed lap', icon: '🏁' },
  { id: 'race1', name: 'Finisher', desc: 'Finish a full circuit', icon: '🏆' },
  { id: 'laps50', name: 'Lap Machine', desc: 'Complete 50 laps', icon: '🔁' },
  { id: 'ghost', name: 'Ghostbuster', desc: 'Beat your own ghost lap', icon: '👻' },
  { id: 'combo5', name: 'Combo Artist', desc: 'Chain 5 tricks in one combo', icon: '🌀' },
  { id: 'tricks10k', name: 'Freestyle Legend', desc: 'Bank 10,000 trick points in one flight', icon: '🤘' },
  { id: 'turtle', name: 'Back on Your Feet', desc: 'Flip the drone over with turtle mode', icon: '🐢' },
  { id: 'crash50', name: 'Crash Test Dummy', desc: 'Crash 50 times', icon: '💥' },
  { id: 'empty', name: 'Running on Fumes', desc: 'Fly a battery down to empty', icon: '🔋' },
  { id: 'replay', name: 'Director\'s Cut', desc: 'Watch an instant replay', icon: '🎬' },
  { id: 'explorer', name: 'Explorer', desc: 'Fly on 6 different maps', icon: '🧭' },
  { id: 'hangar', name: 'Hangar Regular', desc: 'Fly every drone in the hangar', icon: '🔧' },
];

function blank() {
  return { flightTime: 0, distance: 0, topSpeed: 0, maxAlt: 0, crashes: 0, laps: 0, races: 0, sessions: 0, maps: [], drones: [], unlocked: {} };
}

export class Profile {
  constructor() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STORE)); } catch { /* fresh */ }
    this.d = { ...blank(), ...(d || {}) };
    this.saveT = 0;
    this.toastEl = null;
  }

  save() { localStorage.setItem(STORE, JSON.stringify(this.d)); }
  reset() { this.d = blank(); this.save(); }

  has(id) { return !!this.d.unlocked[id]; }

  unlock(id) {
    if (this.d.unlocked[id]) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    this.d.unlocked[id] = Date.now();
    this.save();
    if (this.allowToast?.() !== false) this.toast(a);
  }

  toast(a) {
    if (!this.toastEl) { this.toastEl = document.createElement('div'); this.toastEl.className = 'toasts'; document.body.appendChild(this.toastEl); }
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<i>${a.icon}</i><div><em>Achievement unlocked</em><b>${a.name}</b><span>${a.desc}</span></div>`;
    this.toastEl.appendChild(t);
    this.onToast?.();
    setTimeout(() => t.classList.add('out'), 4200);
    setTimeout(() => t.remove(), 4800);
  }

  // ---------- events from the flight ----------
  sessionStart(mapId, droneName, droneCount) {
    const d = this.d;
    d.sessions++;
    if (!d.maps.includes(mapId)) d.maps.push(mapId);
    this.drone(droneName, droneCount);
    if (d.maps.length >= 6) this.unlock('explorer');
    this.save();
  }
  drone(name, count) {
    const d = this.d;
    if (!d.drones.includes(name)) d.drones.push(name);
    this.droneCount = count;
  }
  crash() { this.d.crashes++; if (this.d.crashes >= 50) this.unlock('crash50'); }
  lap() { this.d.laps++; this.unlock('lap1'); if (this.d.laps >= 50) this.unlock('laps50'); this.save(); }
  race() { this.d.races++; this.unlock('race1'); this.save(); }

  // every frame while flying
  tick(dt, s, airborne) {
    const d = this.d;
    if (s.armed && airborne && !s.crashed) {
      d.flightTime += dt;
      d.distance += s.speed * dt;
      const kmh = s.speed * 3.6;
      if (kmh > d.topSpeed) d.topSpeed = kmh;
      if (s.agl > d.maxAlt) d.maxAlt = s.agl;
      this.unlock('liftoff');
      if (kmh >= 100) this.unlock('ton');
      if (kmh >= 150) this.unlock('speed150');
      if (kmh >= 200) this.unlock('speed200');
      if (s.agl >= 100) this.unlock('alt100');
    }
    if (d.distance >= 1000) this.unlock('km1');
    if (d.distance >= 25000) this.unlock('km25');
    if (d.flightTime >= 600) this.unlock('min10');
    if (d.flightTime >= 3600) this.unlock('hour1');
    if (this.droneCount && d.drones.length >= this.droneCount) this.unlock('hangar');
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 5; this.save(); }
  }
}
