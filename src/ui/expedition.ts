import type { GameState } from '../engine';
import { t } from '../i18n';
import { KEYS, readPref, writePref } from './prefs';

export const climates = ['auto', 'clear', 'rain', 'snow', 'fog', 'sunset'] as const;
export type Climate = typeof climates[number];
const missions = [
  { stat: 'bought', target: 3, reward: 'jade' },
  { stat: 'rentReceived', target: 200, reward: 'ruby' },
  { stat: 'built', target: 4, reward: 'sapphire' },
] as const;
const finishes = ['classic','ivory', ...missions.map(m => m.reward)] as const;
export type Finish = typeof finishes[number];

export function missionProgress(s: GameState, seats: number[], unlocked: readonly string[]) {
  // Nei tavoli locali ogni obiettivo deve essere raggiunto da un singolo giocatore.
  const humans = s.players.filter(p => seats.includes(p.id) && !p.isBot);
  if (!humans.length) return [];
  return missions.map(m => {
    const best = Math.max(0, ...humans.map(p => s.stats?.[p.id]?.[m.stat] ?? 0));
    const done = unlocked.includes(m.reward) || best >= m.target;
    return { ...m, done, count: done ? m.target : best };
  });
}

function available() {
  const saved = readPref(KEYS.rewards)?.split(',') ?? [];
  return finishes.filter(f => f === 'classic' || f === 'ivory' || saved.includes(f));
}
export function readStyle() {
  return {
    finish: available().find(f => f === readPref(KEYS.finish)) ?? 'classic',
    climate: climates.find(w => w === readPref(KEYS.climate)) ?? 'auto',
  };
}

export function expedition(s: GameState, seats: number[], three: boolean): string {
  const prior = available();
  const progress = missionProgress(s,seats,prior);
  const completed = progress.filter(m => m.done).map(m => m.reward);
  if (completed.some(f => !prior.includes(f))) writePref(KEYS.rewards, completed.join(','));
  if (!progress.length && !three) return '';
  const {finish, climate} = readStyle();
  return `<details class="expedition" data-panel="expedition">
    <summary>${t('journey.title')} ${progress.length ? `<span>${completed.length}/${progress.length}</span>` : ''}</summary>
    ${three ? `<div class="map-style">
    <label>${t('journey.weather')}<select data-style="climate">${climates.map(c => `<option value="${c}" ${c === climate ? 'selected' : ''}>${t(`climate.${c}`)}</option>`).join('')}</select></label>
    <label>${t('journey.finish')}<select data-style="finish">${available().map(f => `<option value="${f}" ${f === finish ? 'selected' : ''}>${t(`finish.${f}`)}</option>`).join('')}</select></label>
    </div>` : ''}
    ${progress.length ? `<p>${t('journey.hint')}</p>` : ''}
    ${progress.map(m => `<div class="mission ${m.done ? 'complete' : ''}">
      <span>${t(`journey.${m.stat}`)}</span><b>${m.count}/${m.target}</b>
      <progress aria-label="${t(`journey.${m.stat}`)}" value="${m.count}" max="${m.target}"></progress>
      <small>${t(m.done ? 'journey.earned' : 'journey.reward')} · ${t(`finish.${m.reward}`)}</small>
    </div>`).join('')}
  </details>`;
}
