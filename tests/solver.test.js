const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  solveHalfGroups,
  detectOddCycles,
  parsePastedLine,
  matchPrevGroupBlocks,
  formatGroupsForSheets,
  buildCoOccurrenceMatrixDetailed
} = require('../app.js');
const I18N = require('../i18n.js');

function buildSampleStudents(count = 24) {
  const autonomies = ['autonom', 'puntual', 'suport'];
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      id: `s${i + 1}`,
      name: `Alumne ${i + 1}`,
      gender: i % 2 === 0 ? 'F' : 'M',
      autonomy: autonomies[i % 3],
      prevGroup: i < count / 2 ? 'A' : 'B',
      tag: '',
      pin: ''
    });
  }
  return list;
}

test('equilibra sexe, autonomia, mida i barreja amb trimestre anterior en classe de 24', () => {
  const students = buildSampleStudents(24);
  const incompatibilities = [
    ['s1', 's3'],
    ['s2', 's8'],
    ['s5', 's14']
  ];

  const res = solveHalfGroups(students, incompatibilities, [], { seed: 42 });
  assert.ok(res);
  assert.equal(res.groupAIds.length, 12);
  assert.equal(res.groupBIds.length, 12);
  assert.equal(res.evaluation.conflicts.length, 0);

  const { A, B } = res.evaluation.stats;
  assert.ok(Math.abs(A.F - B.F) <= 1);
  assert.ok(Math.abs(A.M - B.M) <= 1);
  assert.ok(Math.abs(A.autonom - B.autonom) <= 1);
  assert.ok(Math.abs(A.puntual - B.puntual) <= 1);
  assert.ok(Math.abs(A.suport - B.suport) <= 1);
  assert.ok(A.fromPrevA >= 5 && A.fromPrevA <= 7);
  assert.ok(B.fromPrevB >= 5 && B.fromPrevB <= 7);
});

test('respecta afinitats ("Anar junts"), equilibra els 4 nivells d\'autonomia (inclòs Referent) i agrupa Vetllador/a si està activat', () => {
  const students = buildSampleStudents(16);
  students[0].tag = 'vetlladora';
  students[7].tag = 'vetlladora';
  students[3].autonomy = 'referent';
  students[4].autonomy = 'referent';
  students[5].tag = 'nese';
  students[6].tag = 'nese';
  const affinities = [['s2', 's10']];
  const incompatibilities = [['s2', 's3']];

  const res = solveHalfGroups(students, incompatibilities, [], {
    seed: 19,
    affinities,
    weights: { gender: 500, autonomy: 500, history: 100, togetherVetlladora: true }
  });

  assert.equal(res.evaluation.conflicts.length, 0);
  assert.equal(res.evaluation.brokenAffinities.length, 0);
  const inA = new Set(res.groupAIds);
  assert.equal(inA.has('s2'), inA.has('s10'));
  assert.equal(inA.has('s1'), inA.has('s8'));
  assert.equal(res.evaluation.stats.A.referent, 1);
  assert.equal(res.evaluation.stats.B.referent, 1);
  assert.equal(res.evaluation.stats.A.nese, 1);
  assert.equal(res.evaluation.stats.B.nese, 1);
});

test('respecta alumnes fixats manualment a A i B', () => {
  const students = buildSampleStudents(20);
  students[0].pin = 'A';
  students[1].pin = 'A';
  students[2].pin = 'B';

  const res = solveHalfGroups(students, [], [], { seed: 7 });
  assert.ok(res.groupAIds.includes('s1'));
  assert.ok(res.groupAIds.includes('s2'));
  assert.ok(res.groupBIds.includes('s3'));
  assert.equal(res.groupAIds.length, 10);
  assert.equal(res.groupBIds.length, 10);
});

test('gestiona classes senars (23 alumnes) i alumnes amb autonomia sense definir sense errors', () => {
  const students = buildSampleStudents(23);
  students[0].autonomy = '';
  students[1].autonomy = '';
  const res = solveHalfGroups(students, [['s1', 's2']], [], { seed: 99 });
  assert.equal(res.groupAIds.length + res.groupBIds.length, 23);
  assert.equal(Math.abs(res.groupAIds.length - res.groupBIds.length), 1);
  assert.equal(res.evaluation.conflicts.length, 0);
});

test('detecta cicles senars impossibles en 2 grups i minimitza conflictes a 1', () => {
  const students = buildSampleStudents(8);
  const triangle = [
    ['s1', 's2'],
    ['s2', 's3'],
    ['s1', 's3']
  ];
  const cycles = detectOddCycles(students, triangle);
  assert.equal(cycles.length, 1);

  const res = solveHalfGroups(students, triangle, [], { seed: 11 });
  assert.equal(res.evaluation.conflicts.length, 1);
});

test('evita repeticions acumulades al 3r trimestre i calcula la matriu del curs', () => {
  const students = buildSampleStudents(16);
  const t1A = students.slice(0, 8).map((s) => s.id);
  const t1B = students.slice(8, 16).map((s) => s.id);
  const t2A = ['s1', 's2', 's3', 's4', 's9', 's10', 's11', 's12'];
  const t2B = ['s5', 's6', 's7', 's8', 's13', 's14', 's15', 's16'];

  students.forEach((s) => {
    s.prevGroup = t2A.includes(s.id) ? 'A' : 'B';
  });

  const history = [
    { id: 't1', label: 'T1', groupAIds: t1A, groupBIds: t1B },
    { id: 't2', label: 'T2', groupAIds: t2A, groupBIds: t2B }
  ];

  const res = solveHalfGroups(students, [], history, { seed: 123, weights: { gender: 500, autonomy: 500, history: 150, useFullHistory: true } });
  const setA = new Set(res.groupAIds);
  const countInA = (ids) => ids.filter((id) => setA.has(id)).length;
  assert.equal(countInA(['s1', 's2', 's3', 's4']), 2);
  assert.equal(countInA(['s5', 's6', 's7', 's8']), 2);
  assert.equal(countInA(['s9', 's10', 's11', 's12']), 2);
  assert.equal(countInA(['s13', 's14', 's15', 's16']), 2);

  const mat = buildCoOccurrenceMatrixDetailed(students, history);
  assert.equal(mat.termCount, 2);
  assert.equal(mat.counts[0][1], 2); // s1 i s2 junts a T1 i T2
  assert.equal(mat.counts[0][4], 1); // s1 i s5 junts només a T1
  assert.equal(mat.counts[0][12], 0); // s1 i s13 mai junts
});

test('parsePastedLine i matchPrevGroupBlocks funcionen amb Google Sheets / accents', () => {
  assert.equal(parsePastedLine('Nom; Sexe; Autonomia'), null);
  assert.deepEqual(parsePastedLine('Dídac\tMasculí\tNecessita suport\tA\tVetlladora'), {
    name: 'Dídac',
    gender: 'M',
    autonomy: 'suport',
    prevGroup: 'A',
    tag: 'vetlladora'
  });
  assert.deepEqual(parsePastedLine('Abril; Nena; Referent positiu; A;'), {
    name: 'Abril',
    gender: 'F',
    autonomy: 'referent',
    prevGroup: 'A',
    tag: ''
  });
  assert.deepEqual(parsePastedLine('Laia; Nena; Poc autònom; B; NESE'), {
    name: 'Laia',
    gender: 'F',
    autonomy: 'suport',
    prevGroup: 'B',
    tag: 'nese'
  });

  const students = [
    { id: '1', name: 'Àlex Puigdomènech' },
    { id: '2', name: 'Júlia Martí' },
    { id: '3', name: 'Marc Soler' }
  ];
  const matched = matchPrevGroupBlocks(students, '1. Alex Puigdomenech\nDesconegut', 'julia marti');
  assert.equal(matched.assigned.get('1'), 'A');
  assert.equal(matched.assigned.get('2'), 'B');
  assert.deepEqual(matched.unmatched, ['Desconegut']);
});

test('formatGroupsForSheets genera TSV en 2 columnes o taula completa respectant Mode pissarra', () => {
  const cls = {
    groupAName: 'Grup A',
    groupBName: 'Grup B',
    publicView: false,
    students: [
      { id: '1', name: 'Abril', gender: 'F', autonomy: 'autonom', prevGroup: 'A', tag: '' },
      { id: '2', name: 'Biel', gender: 'M', autonomy: 'suport', prevGroup: 'B', tag: 'nese' }
    ],
    lastResult: { groupAIds: ['1'], groupBIds: ['2'] }
  };

  const cols = formatGroupsForSheets(cls, 'columns');
  assert.equal(cols, 'Grup A\tGrup B\nAbril\tBiel');

  const tableFull = formatGroupsForSheets(cls, 'table');
  assert.ok(tableFull.includes('Poc autònom / Suport'));
  assert.ok(tableFull.includes('NESE'));

  cls.publicView = true;
  const tablePublic = formatGroupsForSheets(cls, 'table');
  assert.equal(tablePublic, 'Mig Grup\tNom i cognoms\nGrup A\tAbril\nGrup B\tBiel');
});

test('tots els getElementById de app.js existeixen a index.html i el peu inclou llicència obligatòria', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

  const ids = [...js.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  assert.ok(ids.length > 40);
  for (const id of ids) {
    assert.ok(html.includes(`id="${id}"`), `Falta l'element amb id="${id}" a index.html`);
  }

  assert.ok(html.includes('David Cordones · 2026'));
  assert.ok(html.includes('AGPL v3'));
  assert.ok(html.includes('CC BY-SA 4.0'));
});

test('detectBrowserLang detecta els 5 idiomes i fa fallback a català', () => {
  assert.equal(I18N.detectBrowserLang(['ca-ES', 'es-ES']), 'ca');
  assert.equal(I18N.detectBrowserLang(['es-AR', 'en-US']), 'es');
  assert.equal(I18N.detectBrowserLang(['eu-ES', 'es-ES']), 'eu');
  assert.equal(I18N.detectBrowserLang(['gl-ES', 'es-ES']), 'gl');
  assert.equal(I18N.detectBrowserLang(['en-US', 'fr-FR']), 'en');
  assert.equal(I18N.detectBrowserLang(['fr-FR', 'eu-ES']), 'eu');
  assert.equal(I18N.detectBrowserLang(['fr-FR', 'de-DE', 'it-IT']), 'ca');
  assert.equal(I18N.detectBrowserLang([]), 'ca');
});

test('i18n.js té paritat exacta de claus, 24 alumnes demo per idioma i totes les claus HTML existeixen', () => {
  const langs = I18N.SUPPORTED_LANGS;
  assert.deepEqual(langs, ['ca', 'es', 'eu', 'gl', 'en']);

  const baseKeys = Object.keys(I18N.TRANSLATIONS.ca).sort();
  assert.ok(baseKeys.length > 150);

  for (const lang of langs) {
    const dict = I18N.TRANSLATIONS[lang];
    assert.deepEqual(Object.keys(dict).sort(), baseKeys, `Claus diferents a l'idioma ${lang}`);
    for (const key of baseKeys) {
      assert.equal(typeof dict[key], 'string', `La clau ${key} (${lang}) ha de ser string`);
      assert.ok(dict[key].trim().length > 0, `La clau ${key} (${lang}) no pot ser buida`);
    }
    const demo = I18N.getDemoData(lang);
    assert.equal(demo.names.length, 24, `DEMO_DATA.${lang} ha de tenir 24 noms`);
    assert.ok(demo.className.length > 0);
    assert.ok(demo.termLabel.length > 0);
  }

  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const htmlKeys = [...html.matchAll(/data-i18n(?:-(?:html|placeholder|title|aria-label|alt))?="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(htmlKeys.length > 100);
  for (const key of htmlKeys) {
    assert.ok(key in I18N.TRANSLATIONS.ca, `La clau data-i18n="${key}" de index.html no existeix a i18n.js`);
  }
});

test('parsePastedLine reconeix capçaleres i valors en català, castellà, euskera, gallec i anglès', () => {
  assert.equal(parsePastedLine('Nombre; Sexo; Autonomía'), null);
  assert.equal(parsePastedLine('Izena; Sexua; Autonomia'), null);
  assert.equal(parsePastedLine('Nome e apelidos; Sexo'), null);
  assert.equal(parsePastedLine('Full name; Gender; Autonomy'), null);

  assert.deepEqual(parsePastedLine('Lucía Ortega; Niña; Poco autónomo / Apoyo; Grupo B; PTIS / Auxiliar'), {
    name: 'Lucía Ortega',
    gender: 'F',
    autonomy: 'suport',
    prevGroup: 'B',
    tag: 'vetlladora'
  });

  assert.deepEqual(parsePastedLine('Ane Etxebarria; Neska; Uneko laguntza; A Taldea; HPB'), {
    name: 'Ane Etxebarria',
    gender: 'F',
    autonomy: 'puntual',
    prevGroup: 'A',
    tag: 'nese'
  });

  assert.deepEqual(parsePastedLine('Danel Urrutia; Mutila; Autonomia txikia; B Taldea; Etorri berria'), {
    name: 'Danel Urrutia',
    gender: 'M',
    autonomy: 'suport',
    prevGroup: 'B',
    tag: 'nouvingut'
  });

  assert.deepEqual(parsePastedLine('Brais Varela; Neno; Referente positivo; Grupo A; Coidador/a'), {
    name: 'Brais Varela',
    gender: 'M',
    autonomy: 'referent',
    prevGroup: 'A',
    tag: 'vetlladora'
  });

  assert.deepEqual(parsePastedLine('Alice Bennett; Girl; Occasional help; Group B; Newcomer'), {
    name: 'Alice Bennett',
    gender: 'F',
    autonomy: 'puntual',
    prevGroup: 'B',
    tag: 'nouvingut'
  });

  assert.deepEqual(parsePastedLine('Ben Carter; Boy; High support; Group A; SEN'), {
    name: 'Ben Carter',
    gender: 'M',
    autonomy: 'suport',
    prevGroup: 'A',
    tag: 'nese'
  });
});

test('formatGroupsForSheets exporta en castellà, euskera, gallec i anglès', () => {
  const cls = {
    groupAName: '',
    groupBName: '',
    publicView: false,
    students: [
      { id: '1', name: 'Alice', gender: 'F', autonomy: 'autonom', prevGroup: 'A', tag: '' },
      { id: '2', name: 'Ben', gender: 'M', autonomy: 'suport', prevGroup: 'B', tag: 'nese' }
    ],
    lastResult: { groupAIds: ['1'], groupBIds: ['2'] }
  };

  const enTable = formatGroupsForSheets(cls, 'table', 'en');
  assert.ok(enTable.startsWith('Half Group\tFull name\tGender\tAutonomy\tPrevious term\tTag\n'));
  assert.ok(enTable.includes('Half Group A\tAlice\tGirl\tIndependent\tGroup A\tNone'));
  assert.ok(enTable.includes('Half Group B\tBen\tBoy\tHigh support / Low autonomy\tGroup B\tSEN'));

  const euTable = formatGroupsForSheets(cls, 'table', 'eu');
  assert.ok(euTable.startsWith('Talde Erdia\tIzen-abizenak\tSexua\tAutonomia\tAurreko hiruhilekoa\tEtiketa\n'));
  assert.ok(euTable.includes('HPB'));

  const glTable = formatGroupsForSheets(cls, 'table', 'gl');
  assert.ok(glTable.includes('Medio Grupo A'));
  assert.ok(glTable.includes('NEAE'));

  const esTable = formatGroupsForSheets(cls, 'table', 'es');
  assert.ok(esTable.includes('Medio Grupo B'));
  assert.ok(esTable.includes('Niño'));
});
