import { generate, resolve, standings } from 'bracket-engine';
import type {
  Config,
  Format,
  MatchSpec,
  MatchState,
  Override,
  Result,
  State,
  StandingRow,
  Structure,
} from 'bracket-engine';
import {
  caption,
  columns,
  entryId,
  nameOf,
  refLabel,
  roundTitle,
  toggleResult,
  toggleWithdraw,
} from './helpers.ts';

interface Settings {
  format: Format;
  players: number;
  thirdPlace: boolean;
  reset: boolean;
  groups: number;
  advance: number;
  bracket: 'single-elimination' | 'double-elimination';
}

const settings: Settings = {
  format: 'single-elimination',
  players: 5,
  thirdPlace: false,
  reset: true,
  groups: 2,
  advance: 2,
  bracket: 'single-elimination',
};
// The only things stored: facts. The bracket is derived from them on every draw.
let results: Result[] = [];
let overrides: Override[] = [];

type Child = Node | string | false | null;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  for (const c of children) if (c !== false && c !== null) el.append(c);
  return el;
}

function configOf(s: Settings): Config {
  switch (s.format) {
    case 'single-elimination':
      return { format: s.format, raceTo: 5, thirdPlaceMatch: s.thirdPlace };
    case 'double-elimination':
      return { format: s.format, raceTo: 5, grandFinalReset: s.reset };
    case 'round-robin':
      return { format: s.format, raceTo: 5 };
    case 'groups-to-bracket':
      return {
        format: s.format,
        groups: s.groups,
        advance: s.advance,
        bracket: s.bracket,
        raceTo: 5,
        thirdPlaceMatch: s.thirdPlace,
        grandFinalReset: s.reset,
      };
  }
}

const entries = (n: number): { id: string }[] =>
  Array.from({ length: n }, (_, i) => ({ id: entryId(i) }));

function seat(spec: MatchSpec, state: MatchState, slot: 0 | 1): HTMLElement {
  const who = state.slots[slot];
  if (who === null) {
    return h('div', 'seat empty', refLabel(spec.slots[slot]));
  }
  const button = h('button', 'seat', nameOf(who));
  button.type = 'button';
  if (state.winner === who) button.classList.add('won');
  if (state.loser === who) button.classList.add('lost');
  button.title =
    state.winner === who ? 'Click to take this win back' : `Record a win for ${nameOf(who)}`;
  button.setAttribute('aria-pressed', String(state.winner === who));
  button.addEventListener('click', () => {
    results = toggleResult(results, state.id, who);
    draw();
  });
  return button;
}

function card(spec: MatchSpec, state: MatchState): HTMLElement {
  const el = h('div', `match ${state.status}`);
  const note =
    state.status === 'skipped'
      ? 'Not needed'
      : state.forfeit
        ? 'Win by forfeit'
        : `${state.id} · first to ${String(state.raceTo)}`;
  el.append(h('div', 'meta', note), seat(spec, state, 0), seat(spec, state, 1));
  return el;
}

function bracketView(structure: Structure, state: State): HTMLElement {
  const specs = new Map(structure.matches.map((m) => [m.id, m]));
  const states = new Map(state.matches.map((m) => [m.id, m]));
  const wrap = h('div', 'bracket');
  const section = (title: string, cols: { heading: string; ids: string[] }[]): void => {
    if (cols.length === 0) return;
    const row = h('div', 'columns');
    for (const col of cols) {
      const column = h('div', 'column', h('h4', '', col.heading));
      for (const id of col.ids) {
        const spec = specs.get(id);
        const st = states.get(id);
        if (spec && st) column.append(card(spec, st));
      }
      row.append(column);
    }
    wrap.append(h('h3', '', title), h('div', 'scroll', row));
  };
  const ids = (list: { matches: readonly MatchState[] }): string[] => list.matches.map((m) => m.id);

  const main = columns(state.matches, 'main');
  const last = Math.max(0, ...main.map((c) => c.round));
  const double =
    structure.format === 'double-elimination' || structure.bracket === 'double-elimination';
  section(
    double ? 'Winners bracket' : 'Bracket',
    main.map((c) => ({ heading: roundTitle(c.round, last), ids: ids(c) })),
  );
  section(
    'Losers bracket',
    columns(state.matches, 'losers').map((c) => ({
      heading: `Losers round ${String(c.round)}`,
      ids: ids(c),
    })),
  );
  const grand = state.matches.filter((m) => m.stage === 'grand');
  section(
    'Grand final',
    grand.map((m) => ({
      heading: m.id === 'GF' ? 'Grand final' : 'Second grand final',
      ids: [m.id],
    })),
  );
  const third = state.matches.filter((m) => m.stage === 'third').map((m) => m.id);
  section('Third place', third.length > 0 ? [{ heading: 'Third place', ids: third }] : []);
  return wrap;
}

function table(rows: readonly StandingRow[], showPlace: boolean): HTMLElement {
  const t = h('table', 'standings');
  t.append(
    h(
      'thead',
      '',
      h('tr', '', ...['Place', 'Player', 'W', 'L', 'Games +/-'].map((c) => h('th', '', c))),
    ),
  );
  const body = h('tbody', '');
  for (const r of rows) {
    const withdrawn = overrides.some((o) => o.kind === 'withdraw' && o.entrant === r.entrant);
    body.append(
      h(
        'tr',
        withdrawn ? 'withdrawn' : '',
        h('td', '', showPlace && r.place !== null ? String(r.place) : '–'),
        h('td', '', nameOf(r.entrant), withdrawn && ' (withdrawn)'),
        h('td', '', String(r.wins)),
        h('td', '', String(r.losses)),
        h(
          'td',
          '',
          r.gameDifference > 0 ? `+${String(r.gameDifference)}` : String(r.gameDifference),
        ),
      ),
    );
  }
  t.append(body);
  return t;
}

/** The matches of a round-robin stage, listed by round. */
function rounds(
  structure: Structure,
  state: MatchState[],
  stage: 'main' | 'group',
  group?: number,
): HTMLElement {
  const specs = new Map(structure.matches.map((m) => [m.id, m]));
  const mine = state.filter(
    (m) => m.stage === stage && (group === undefined || specs.get(m.id)?.group === group),
  );
  const wrap = h('div', 'rounds');
  for (const col of columns(mine, stage)) {
    const row = h('div', 'round', h('h4', '', `Round ${String(col.round)}`));
    for (const m of col.matches) {
      const spec = specs.get(m.id);
      if (spec) row.append(card(spec, m));
    }
    wrap.append(row);
  }
  return wrap;
}

/** A group's own table, ranked by the engine as a round robin of just its members. */
function groupRows(structure: Structure, state: State, group: number): StandingRow[] {
  const members = structure.groups?.[group] ?? [];
  const mini = generate(
    { format: 'round-robin', raceTo: 5 },
    members.map((id) => ({ id })),
  );
  const key = (a: string | null, b: string | null): string => [a, b].sort().join('|');
  const groupOf = new Map(structure.matches.map((m) => [m.id, m.group]));
  const played = new Map(
    state.matches
      .filter((m) => groupOf.get(m.id) === group && m.status === 'complete' && m.winner !== null)
      .map((m) => [key(m.slots[0], m.slots[1]), m.winner ?? '']),
  );
  const own: Result[] = mini.matches.flatMap((m) => {
    const [a, b] = m.slots.map((r) => (r.kind === 'seed' ? (members[r.seed - 1] ?? null) : null));
    const winner = played.get(key(a ?? null, b ?? null));
    return winner === undefined ? [] : [{ match: m.id, winner }];
  });
  const mineState = resolve(mini, own, overrides);
  return standings(mini, mineState);
}

function outputView(structure: Structure, state: State): HTMLElement {
  const out = h('div', 'output');
  out.append(h('p', 'caption', caption(state.matches, state.champion)));
  if (state.champion !== null) {
    out.append(h('div', 'champion', '🏆 ', h('strong', '', nameOf(state.champion))));
  }

  if (structure.format === 'round-robin') {
    out.append(h('h3', '', 'Matches'), rounds(structure, [...state.matches], 'main'));
    out.append(h('h3', '', 'Standings'), table(standings(structure, state), true));
  } else if (structure.format === 'groups-to-bracket') {
    out.append(h('h2', '', 'Group stage'));
    (structure.groups ?? []).forEach((_, g) => {
      const box = h('section', 'group', h('h3', '', `Group ${String.fromCharCode(65 + g)}`));
      box.append(rounds(structure, [...state.matches], 'group', g));
      box.append(table(groupRows(structure, state, g), true));
      out.append(box);
    });
    const hasBracket = structure.matches.some((m) => m.stage !== 'group');
    if (hasBracket) {
      out.append(
        h('h2', '', 'Bracket'),
        h('p', 'hint', 'Seats fill when every group match is done: place first, then record.'),
        bracketView(structure, state),
      );
    }
    out.append(h('h3', '', 'Overall'), table(standings(structure, state), true));
  } else {
    out.append(
      bracketView(structure, state),
      h('h3', '', 'Standings'),
      table(standings(structure, state), true),
    );
  }

  const chips = h('div', 'chips', h('span', '', 'Withdraw a player: '));
  for (const id of structure.entries) {
    const on = overrides.some((o) => o.kind === 'withdraw' && o.entrant === id);
    const b = h('button', on ? 'chip on' : 'chip', nameOf(id));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', () => {
      overrides = toggleWithdraw(overrides, id);
      draw();
    });
    chips.append(b);
  }
  out.append(chips);
  return out;
}

const root = document.getElementById('output');

function draw(): void {
  if (!root) return;
  const structure = generate(configOf(settings), entries(settings.players));
  const state = resolve(structure, results, overrides);
  root.replaceChildren(outputView(structure, state));
  for (const el of document.querySelectorAll<HTMLElement>('[data-show]')) {
    const f = el.dataset['show'] ?? '';
    const bracketIs = (b: string): boolean =>
      settings.format === b || (settings.format === 'groups-to-bracket' && settings.bracket === b);
    el.hidden = !(
      (f === 'third' && bracketIs('single-elimination')) ||
      (f === 'reset' && bracketIs('double-elimination')) ||
      (f === 'groups' && settings.format === 'groups-to-bracket')
    );
  }
}

function bind(): void {
  const field = (id: string): HTMLInputElement & HTMLSelectElement => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`missing #${id}`);
    return el as HTMLInputElement & HTMLSelectElement;
  };
  const change = (): void => {
    results = [];
    overrides = [];
    draw();
  };
  const on = (id: string, apply: (el: HTMLInputElement & HTMLSelectElement) => void): void => {
    const el = field(id);
    el.addEventListener('change', () => {
      apply(el);
      change();
    });
  };
  on('format', (el) => (settings.format = el.value as Format));
  on('players', (el) => (settings.players = Number(el.value)));
  on('third', (el) => (settings.thirdPlace = el.checked));
  on('reset', (el) => (settings.reset = el.checked));
  on('groups', (el) => (settings.groups = Number(el.value)));
  on('advance', (el) => (settings.advance = Number(el.value)));
  on('bracket', (el) => (settings.bracket = el.value as Settings['bracket']));
  field('clear').addEventListener('click', change);
}

bind();
draw();
