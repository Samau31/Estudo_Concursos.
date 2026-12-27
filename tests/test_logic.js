'use strict';
/* Testes da lógica e das contagens embutidas. Rodar: node tests/test_logic.js */
const assert = require('assert');
const seed = require('../assets/seed.js');
const app = require('../assets/app.js');

let n = 0;
function ok(cond, msg) { assert(cond, msg); n++; console.log('ok -', msg); }

/* contagens de referência */
const by = k => seed.filter(r => r.kind === k);
ok(by('banca').length === 58, '58 bancas');
ok(by('cargo').length === 35, '35 cargos');
ok(by('prova').length === 42, '42 provas oficiais');
ok(by('gabarito').length === 42, '42 gabaritos');
ok(by('concurso').length === 16, '16 editais verificados');
ok(by('material').filter(r => r.data.origem === 'lei-seca').length === 14, '14 referências de lei seca');
ok(by('questao').length === 300, '300 questões de treino');

const dist = {};
by('questao').forEach(q => { dist[q.data.disciplina] = (dist[q.data.disciplina] || 0) + 1; });
const esperado = {
  'Português': 50, 'Matemática e Raciocínio Lógico': 45, 'Informática': 35,
  'Direito Constitucional': 35, 'Direito Administrativo': 35, 'Administração': 25,
  'Conhecimentos Gerais': 20, 'Ética e Atualidades': 15,
  'Arquivologia e Redação Oficial': 15, 'Direito Civil': 9, 'Direito Penal': 8,
  'Direito Processual Civil': 4, 'Direito Processual Penal': 4
};
assert.deepStrictEqual(dist, esperado); n++;
console.log('ok - distribuição por disciplina confere');

const bancasProvas = {};
by('prova').forEach(p => { bancasProvas[p.data.banca] = (bancasProvas[p.data.banca] || 0) + 1; });
assert.deepStrictEqual(bancasProvas, { Cebraspe: 11, Quadrix: 11, Vunesp: 5, IBFC: 3, Cesgranrio: 7, Idecan: 3, Fundatec: 1, Consulpam: 1 }); n++;
console.log('ok - provas por banca: Cebraspe 11, Quadrix 11, Vunesp 5, IBFC 3, Cesgranrio 7, Idecan 3, Fundatec 1, Consulpam 1');

/* integridade das questões */
const enunciados = new Set();
by('questao').forEach(q => {
  const d = q.data;
  assert(Array.isArray(d.alternativas) && d.alternativas.length === 5, '5 alternativas');
  assert(d.gabarito >= 0 && d.gabarito <= 4, 'gabarito válido');
  assert(d.comentario && d.comentario.length > 10, 'comentário presente');
  assert(!enunciados.has(d.enunciado), 'sem enunciado duplicado');
  enunciados.add(d.enunciado);
  assert(d.favorita === false, 'sem progresso embutido');
});
n++; console.log('ok - 300 questões íntegras, comentadas e sem duplicidade');

/* integridade das provas/gabaritos */
by('prova').forEach(p => {
  assert(/^https:\/\//.test(p.data.linkProva), 'link oficial da prova');
  assert(p.data.linkGabaritoOficial || p.data.linkGabaritoPreliminar, 'link de gabarito');
  assert(p.data.feita === false && p.data.favorita === false, 'sem progresso embutido');
});
by('gabarito').forEach(g => assert(/^https:\/\//.test(g.data.link), 'link oficial do gabarito'));
n++; console.log('ok - 42 pares prova+gabarito com links https oficiais');
const comSequencia = by('gabarito').filter(g => g.data.respostas &&
  Object.keys(app.parseRespostas(g.data.respostas)).length >= 10);
ok(comSequencia.length === 11, '11 gabaritos com sequência oficial p/ correção automática');
by('concurso').forEach(c => {
  assert(/^https:\/\//.test(c.data.linkOficial || c.data.linkOrgao || ''), 'edital com link oficial');
  assert(c.data.origem === 'edital-verificado', 'edital verificado');
});
n++; console.log('ok - 16 editais verificados com link oficial');

/* responder questão + simulado */
const qs = by('questao').slice(0, 10);
const escolhas = qs.map((q, i) => (i < 7 ? q.data.gabarito : (q.data.gabarito + 1) % 5));
const grade = app.gradeAnswers(qs, escolhas);
ok(grade.acertos === 7 && grade.total === 10 && grade.percentual === 70, 'correção de simulado 7/10');
const comBranco = app.gradeAnswers(qs, [qs[0].data.gabarito, null]);
ok(comBranco.acertos === 1 && comBranco.detalhe[1].escolha === null, 'questão em branco não pontua');

/* estatísticas só das respostas reais */
const answers = {};
grade.detalhe.forEach(d => { answers[d.questaoId] = { escolha: d.escolha, correta: d.correta, em: Date.now() }; });
const stats = app.computeStats(seed, answers);
ok(stats.total === 10 && stats.acertos === 7 && stats.hoje === 10 && stats.sequencia === 1,
   'desempenho calculado das respostas');
ok(app.computeStats(seed, {}).total === 0, 'começa sem desempenho fictício');

/* revisão espaçada */
let card = { nivel: 0, revisoes: 0 };
card = Object.assign(card, app.nextReview(card, true, 0));
ok(card.nivel === 1 && card.proximaRevisao === 864e5, 'acerto agenda revisão em 1 dia');
card = Object.assign(card, app.nextReview(card, false, 0));
ok(card.nivel === 0 && card.proximaRevisao === 0, 'erro volta para revisão imediata');

/* backup exportar/importar (formato de registros do Muse) */
const state = {
  records: seed.map(r => ({ id: r.id, kind: r.kind, data: JSON.parse(JSON.stringify(r.data)) })),
  answers, perfil: { nome: 'Teste', metaDiaria: 20, tema: 'dark' }
};
state.records.push({ id: 'u1', kind: 'tarefa', data: { titulo: 'Revisar Português', disciplina: 'Português', data: '2026-12-28', feita: false } });
const backup = app.buildBackup(state);
ok(Array.isArray(backup.records) && backup.records.every(r => r.kind && r.data),
   'backup no formato {records:[{kind,data}]}');
const parsed = app.parseBackup(JSON.parse(JSON.stringify(backup)));
const novo = { records: [], answers: {}, perfil: {} };
app.applyBackup(novo, parsed, 'replace');
ok(novo.records.filter(r => r.kind === 'questao').length === 300, 'importação restaura 300 questões');
ok(Object.keys(novo.answers).length === 10, 'importação restaura respostas');
ok(novo.perfil.nome === 'Teste' && novo.perfil.tema === 'dark', 'importação restaura perfil');
const antes = novo.records.length;
app.applyBackup(novo, parsed, 'merge');
ok(novo.records.length === antes, 'mesclar o mesmo backup não duplica registros');
assert.throws(() => app.parseBackup({ foo: 1 }), /records/); n++;
console.log('ok - arquivo inválido é recusado com erro claro');


/* folha de respostas oficial com anulada fora da conta */
const folha = app.gradeFolha('1-A 2-C 3-X 4-B 5-D', { 1: 'A', 2: 'B', 3: 'C', 4: 'B' });
ok(folha.total === 5 && folha.validas === 4 && folha.acertos === 2 && folha.erros === 1 &&
   folha.brancos === 1 && folha.anuladas.join() === '3' && folha.percentual === 50,
   'folha oficial: anulada fora da conta');
const folhaReal = comSequencia[0];
const gabReal = app.parseRespostas(folhaReal.data.respostas);
const escolhasReais = {};
Object.keys(gabReal).forEach(k => { escolhasReais[k] = gabReal[k]; });
const correcaoReal = app.gradeFolha(folhaReal.data.respostas, escolhasReais);
ok(correcaoReal.acertos === correcaoReal.validas && correcaoReal.percentual === 100,
   'folha com sequência oficial real corrige 100% ao marcar o gabarito');

/* certo/errado com penalidade estilo Cebraspe */
const ce = app.gradeCertoErrado(
  [{ afirmacaoCorreta: true }, { afirmacaoCorreta: false }, { afirmacaoCorreta: true }, { afirmacaoCorreta: false }],
  ['C', 'E', 'E', null]);
ok(ce.acertos === 2 && ce.erros === 1 && ce.brancos === 1 && ce.notaBruta === 2 && ce.notaLiquida === 1,
   'certo/errado: uma errada anula uma certa, branco não penaliza');

/* revisão espaçada avançada esqueci/difícil/bom/fácil */
let card2 = { nivel: 2, revisoes: 3 };
ok(app.nextReviewGrade(card2, 0, 0).proximaRevisao === 0, 'esqueci volta hoje');
ok(app.nextReviewGrade(card2, 1, 0).proximaRevisao === 864e5, 'difícil volta em 1 dia');
ok(app.nextReviewGrade(card2, 2, 0).proximaRevisao === 7 * 864e5, 'bom avança no intervalo');
ok(app.nextReviewGrade(card2, 3, 0).proximaRevisao >= app.nextReviewGrade(card2, 2, 0).proximaRevisao,
   'fácil agenda igual ou depois do bom');

/* diagnóstico + previsão rotulada como estimativa */
ok(app.diagnosticLevel(40, 10) === 'iniciante' && app.diagnosticLevel(60, 10) === 'intermediário' &&
   app.diagnosticLevel(90, 10) === 'avançado', 'níveis do diagnóstico');
const prev = app.forecast({ total: 100, acertos: 60, percentual: 60 }, 70);
ok(prev && prev.questoesParaMeta > 0 && /Estimativa/.test(prev.rotulo), 'previsão é estimativa rotulada');
ok(app.daysUntil('2027-01-04', new Date(2026, 11, 27).getTime()) === 8, 'contagem regressiva de prazo');

/* plano automático + redistribuição de atrasadas */
const plano = app.buildAutoPlan({
  disciplinas: [{ nome: 'Português', pct: 40 }, { nome: 'Informática', pct: 90 }],
  inicio: '2026-12-28', dataProva: '2027-01-04', horasDia: 2
});
ok(plano.length >= 7 && plano[0].disciplina === 'Português' &&
   plano.every(t => t.data >= '2026-12-28' && t.data < '2027-01-04'),
   'plano automático prioriza disciplina fraca até a prova');
const tarefas = [
  { id: 't1', kind: 'tarefa', data: { titulo: 'A', data: '2026-12-20', feita: false } },
  { id: 't2', kind: 'tarefa', data: { titulo: 'B', data: '2026-12-21', feita: false } },
  { id: 't3', kind: 'tarefa', data: { titulo: 'C', data: '2026-12-20', feita: true } }
];
ok(app.redistributeTasks(tarefas, '2026-12-27', 2) === 2 &&
   tarefas[0].data.data === '2026-12-27' && tarefas[2].data.data === '2026-12-20',
   'redistribuição move atrasadas e preserva feitas');

/* migração 1.0.0 -> 2.0.0 sem duplicar nem apagar progresso */
const estadoV1 = {
  records: seed.filter(r => ['banca', 'questao', 'prova'].includes(r.kind))
    .slice(0, 40).map(r => ({ id: r.id, kind: r.kind, data: JSON.parse(JSON.stringify(r.data)) })),
  answers: { 'seed-questao-1': { escolha: 0, correta: true, em: 1 } }, perfil: {}
};
estadoV1.records[0].data.favorita = true;
const mig1 = app.mergeSeed(estadoV1, seed);
const totalAposMig = estadoV1.records.length;
const mig2 = app.mergeSeed(estadoV1, seed);
ok(mig1.added > 0 && estadoV1.records.length === seed.length && mig2.added === 0 &&
   estadoV1.records.length === totalAposMig, 'migração acrescenta referências sem duplicar');
ok(estadoV1.answers['seed-questao-1'].correta === true, 'migração preserva progresso');
ok(by('concurso').every(c => estadoV1.records.some(r => r.id === c.id)), 'migração traz os 16 editais');

/* backup com novos tipos (redação/diagnóstico/tentativa) */
state.records.push({ id: 'u2', kind: 'redacao', data: { tema: 'Tema X', texto: 'Texto', rubrica: [3,3,3,3,3], totalRubrica: 15, em: 123 } });
state.records.push({ id: 'u3', kind: 'diagnostico', data: { em: 124, total: 26, acertos: 13, percentual: 50, porDisciplina: {} } });
state.records.push({ id: 'u4', kind: 'tentativa', data: { prova: 'Prova X', em: 125, acertos: 40, validas: 50, percentual: 80 } });
const backup2 = app.buildBackup(state);
const parsed2 = app.parseBackup(JSON.parse(JSON.stringify(backup2)));
ok(['redacao', 'diagnostico', 'tentativa'].every(k => parsed2.some(r => r.kind === k)),
   'backup inclui redação, diagnóstico e tentativa');
const novo2 = { records: [], answers: {}, perfil: {} };
app.applyBackup(novo2, parsed2, 'replace');
ok(novo2.records.some(r => r.kind === 'redacao') && novo2.records.some(r => r.kind === 'diagnostico'),
   'importação restaura novos tipos');
const antes2 = novo2.records.length;
app.applyBackup(novo2, parsed2, 'merge');
ok(novo2.records.length === antes2, 'mesclar backup novo não duplica');

console.log('\n' + n + ' verificações aprovadas.');
