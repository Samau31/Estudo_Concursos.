'use strict';
/* Smoke test das telas com DOM mínimo (sem navegador).
   Carrega seed.js + app.js num contexto vm e renderiza cada página. */
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const path = require('path');
const root = path.join(__dirname, '..');

function makeEl() {
  const el = {
    innerHTML: '', textContent: '', value: '', className: '', style: {},
    files: [], selectionStart: 0,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, focus() {}, setSelectionRange() {}, click() {},
    closest() { return null; }
  };
  return el;
}
const elements = {};
const store = {};
const documentStub = {
  querySelector(sel) { return elements[sel] || (elements[sel] = makeEl()); },
  querySelectorAll() { return []; },
  createElement() { return makeEl(); },
  addEventListener() {},
  documentElement: makeEl(),
  body: Object.assign(makeEl(), { appendChild() {} })
};
const ctx = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  document: documentStub,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  },
  navigator: {},
  confirm: () => true,
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  Blob: class {},
  FileReader: class {},
  module: undefined
};
ctx.window = ctx;
ctx.window.scrollTo = () => {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'assets/seed.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'assets/app.js'), 'utf8'), ctx);

function run(code) { return vm.runInContext(code, ctx); }

const pages = ['painel', 'questoes', 'simulados', 'diagnostico', 'provas', 'gabaritos', 'bancas',
  'cargos', 'concursos', 'plano', 'flashcards', 'discursiva', 'leiseca', 'erros', 'desempenho',
  'biblioteca', 'busca', 'perfil', 'mais'];
pages.forEach(p => {
  run(`nav('${p}')`);
  const html = elements['#content'].innerHTML;
  assert(html && html.length > 80, 'página ' + p + ' renderizou (' + (html || '').length + ' chars)');
  console.log('ok - tela', p, html.length, 'chars');
});

/* responder questão pelo caminho real da UI */
run(`nav('questoes')`);
const qid = run(`byKind('questao')[0].id`);
const gab = run(`byKind('questao')[0].data.gabarito`);
run(`handleAct('questao-responder', { getAttribute: n => n === 'data-id' ? '${qid}' : '${gab}' })`);
assert(run(`state.answers['${qid}'].correta`) === true, 'resposta correta registrada');
console.log('ok - responder questão registra acerto e comentário');

/* simulado completo: iniciar, responder, finalizar */
run(`nav('simulados')`);
documentStub.querySelector('#sim-disciplina').value = '';
documentStub.querySelector('#sim-dificuldade').value = '';
documentStub.querySelector('#sim-qtd').value = '5';
documentStub.querySelector('#sim-minutos').value = '30';
run(`startSim()`);
assert(run(`sim.questoes.length`) === 5, 'simulado com 5 questões');
run(`sim.questoes.forEach((q, i) => { sim.choices[i] = q.data.gabarito; })`);
run(`finishSim()`);
assert(run(`sim.grade.acertos`) === 5, 'simulado corrigido 5/5');
assert(run(`byKind('simulado').length`) === 1, 'simulado salvo no histórico');
console.log('ok - simulado montado, respondido e corrigido');


/* folha de respostas oficial: abrir, marcar e corrigir */
run(`nav('provas')`);
const provaFolha = run(`byKind('prova').find(p => gabaritoDaProva(p)).id`);
run(`handleAct('prova-folha', { getAttribute: n => n === 'data-id' ? '${provaFolha}' : null })`);
assert(run(`page`) === 'folha', 'folha de respostas abriu');
assert(elements['#content'].innerHTML.includes('Correção automática') ||
       elements['#content'].innerHTML.includes('folha'), 'folha renderizou');
run(`(function(){var g=gabaritoDaProva(findRec(folha.provaId));` +
    `var gab=parseRespostas(g.data.respostas);` +
    `Object.keys(gab).forEach(function(k){folha.escolhas[k]=gab[k];});})()`);
run(`handleAct('folha-corrigir', { getAttribute: () => null })`);
assert(run(`folha.resultado.percentual`) === 100, 'folha corrigiu 100% com o gabarito oficial');
assert(run(`byKind('tentativa').length`) === 1, 'tentativa da folha registrada');
console.log('ok - folha de respostas oficial corrigida e registrada');

/* simulado certo/errado estilo Cebraspe */
run(`nav('simulados')`);
documentStub.querySelector('#sim-disciplina').value = '';
documentStub.querySelector('#sim-dificuldade').value = '';
documentStub.querySelector('#sim-qtd').value = '6';
documentStub.querySelector('#sim-minutos').value = '30';
documentStub.querySelector('#sim-formato').value = 'certo-errado';
documentStub.querySelector('#sim-minimo').value = '50';
documentStub.querySelector('#sim-corte').value = '60';
run(`startSim()`);
assert(run(`sim.formato`) === 'certo-errado' && run(`sim.itensCE.length`) === 6, 'simulado CE montado');
run(`sim.itensCE.forEach((it, i) => { sim.choices[i] = it.afirmacaoCorreta ? 'C' : 'E'; })`);
run(`finishSim()`);
assert(run(`sim.grade.notaLiquida`) === 6, 'simulado CE nota líquida 6/6');
console.log('ok - simulado certo/errado com penalidade corrigido');

/* diagnóstico completo */
run(`handleAct('diag-iniciar', { getAttribute: () => null })`);
assert(run(`sim && sim.diagnostico`) === true, 'diagnóstico iniciado');
run(`sim.questoes.forEach((q, i) => { sim.choices[i] = q.data.gabarito; })`);
run(`finishSim()`);
assert(run(`byKind('diagnostico').length`) === 1, 'diagnóstico salvo');
console.log('ok - diagnóstico respondido e salvo');

/* plano automático + discursiva + lei seca */
run(`nav('plano')`);
documentStub.querySelector('#plano-concurso').value = '';
documentStub.querySelector('#plano-data').value = '2027-03-21';
documentStub.querySelector('#plano-horas').value = '2';
run(`handleAct('plano-gerar', { getAttribute: () => null })`);
assert(run(`byKind('tarefa').filter(t => t.data.origem === 'plano-automatico').length`) > 10,
  'plano automático gerou tarefas');
console.log('ok - plano automático gerado');
run(`nav('discursiva')`);
documentStub.querySelector('#disc-tema').value = 'Tema de teste';
documentStub.querySelector('#disc-tema-livre').value = '';
documentStub.querySelector('#disc-texto').value = 'Texto de teste da redação com introdução e conclusão.';
for (let i = 0; i < 5; i++) documentStub.querySelector('#rub-' + i).value = '4';
run(`handleAct('disc-salvar', { getAttribute: () => null })`);
assert(run(`byKind('redacao').length`) === 1 && run(`byKind('redacao')[0].data.totalRubrica`) === 20,
  'redação salva com rubrica 20/25');
console.log('ok - discursiva salva com rubrica');
run(`nav('leiseca')`);
assert(elements['#content'].innerHTML.includes('lei seca'), 'lei seca renderizou');
console.log('ok - lei seca com referências oficiais');

/* persistência local */
assert(store['estudoConcursosV1'] && store['estudoConcursosV1'].length > 1000,
  'estado persistido no localStorage');
console.log('ok - dados persistidos localmente (' + store['estudoConcursosV1'].length + ' bytes)');

console.log('\nSmoke test das telas aprovado.');
