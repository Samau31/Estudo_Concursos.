'use strict';
/* Estudo para Concursos Públicos — Android offline.
   Núcleo sem internet; dados no localStorage do WebView.
   Catálogos de referência em seed.js (extraídos da versão do Muse). */

/* ---------- lógica pura (testável em Node) ---------- */
function uid(){return 'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function todayKey(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function shuffle(a,rnd){a=a.slice();rnd=rnd||Math.random;for(var i=a.length-1;i>0;i--){var j=Math.floor(rnd()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function gradeAnswers(questions,choices){
  var acertos=0,detalhe=[];
  questions.forEach(function(q,i){
    var escolha=(choices&&choices[i]!=null)?choices[i]:null;
    var correta=escolha!==null&&Number(escolha)===Number(q.data.gabarito);
    if(correta)acertos++;
    detalhe.push({questaoId:q.id,escolha:escolha,correta:correta});
  });
  return {total:questions.length,acertos:acertos,percentual:questions.length?Math.round(acertos/questions.length*100):0,detalhe:detalhe};
}
function computeStats(records,answers){
  var questoes={};records.forEach(function(r){if(r.kind==='questao')questoes[r.id]=r;});
  var total=0,acertos=0,porDisciplina={},porDificuldade={},dias={};
  Object.keys(answers||{}).forEach(function(id){
    var q=questoes[id];if(!q)return;var a=answers[id];
    total++;if(a.correta)acertos++;
    var d=q.data.disciplina||'Outras';
    porDisciplina[d]=porDisciplina[d]||{total:0,acertos:0};
    porDisciplina[d].total++;if(a.correta)porDisciplina[d].acertos++;
    var dif=q.data.dificuldade||'—';
    porDificuldade[dif]=porDificuldade[dif]||{total:0,acertos:0};
    porDificuldade[dif].total++;if(a.correta)porDificuldade[dif].acertos++;
    if(a.em)dias[todayKey(new Date(a.em))]=true;
  });
  var hoje=todayKey(),ontem=todayKey(new Date(Date.now()-864e5)),seq=0,cursor=dias[hoje]?new Date():new Date(Date.now()-864e5);
  if(dias[hoje]||dias[ontem]){while(dias[todayKey(cursor)]){seq++;cursor=new Date(cursor.getTime()-864e5);}}
  var hojeCount=0;Object.keys(answers||{}).forEach(function(id){var a=answers[id];if(a.em&&todayKey(new Date(a.em))===hoje&&questoes[id])hojeCount++;});
  return {total:total,acertos:acertos,percentual:total?Math.round(acertos/total*100):0,
    porDisciplina:porDisciplina,porDificuldade:porDificuldade,sequencia:seq,hoje:hojeCount};
}
/* Revisão espaçada simples: intervalos crescentes conforme acertos seguidos. */
var REVIEW_DAYS=[1,3,7,15,30,60];
function nextReview(card,acertou,now){
  if(now==null)now=Date.now();
  var nivel=acertou?Math.min((card.nivel||0)+1,REVIEW_DAYS.length):0;
  var dias=acertou?REVIEW_DAYS[Math.min(nivel-1,REVIEW_DAYS.length-1)]:0;
  return {nivel:nivel,proximaRevisao:now+dias*864e5,revisoes:(card.revisoes||0)+1};
}
function buildBackup(state){
  var records=state.records.map(function(r){return {kind:r.kind,data:r.data};});
  Object.keys(state.answers||{}).forEach(function(id){
    var a=state.answers[id];
    records.push({kind:'resposta',data:{questaoId:id,escolha:a.escolha,correta:!!a.correta,em:a.em||null,origem:a.origem||'treino',motivo:a.motivo||''}});
  });
  records.push({kind:'perfil',data:state.perfil||{}});
  return {app:'estudo-para-concursos-publicos',versao:2,exportadoEm:new Date().toISOString(),records:records};
}
function parseBackup(obj){
  var list=null;
  if(Array.isArray(obj))list=obj;
  else if(obj&&Array.isArray(obj.records))list=obj.records;
  if(!list)throw new Error('Arquivo não reconhecido: esperado JSON com "records".');
  var kinds=['banca','cargo','concurso','prova','questao','gabarito','tarefa','flashcard','material','simulado','resposta','noticia','perfil','redacao','diagnostico','tentativa'];
  var out=[];
  list.forEach(function(r){
    if(r&&kinds.indexOf(r.kind)>=0&&r.data&&typeof r.data==='object')out.push({kind:r.kind,data:r.data});
  });
  if(!out.length)throw new Error('Nenhum registro válido no arquivo.');
  return out;
}
function applyBackup(state,records,mode){
  var perfil=null,answers={},rest=[];
  records.forEach(function(r){
    if(r.kind==='perfil')perfil=r.data;
    else if(r.kind==='resposta'&&r.data.questaoId)answers[r.data.questaoId]={escolha:r.data.escolha,correta:!!r.data.correta,em:r.data.em||Date.now(),origem:r.data.origem||'importado',motivo:r.data.motivo||''};
    else if(r.kind!=='noticia')rest.push(r);
  });
  if(mode==='replace'){
    state.records=rest.map(function(r,i){return {id:r.data.__id||('imp-'+r.kind+'-'+i+'-'+uid()),kind:r.kind,data:r.data};});
    state.answers=answers;
  }else{
    var seen={};state.records.forEach(function(r){seen[r.kind+'|'+recordKey(r)]=true;});
    rest.forEach(function(r){
      var key=r.kind+'|'+recordKey({kind:r.kind,data:r.data});
      if(!seen[key]){state.records.push({id:uid(),kind:r.kind,data:r.data});seen[key]=true;}
    });
    Object.keys(answers).forEach(function(id){if(!state.answers[id])state.answers[id]=answers[id];});
  }
  if(perfil)state.perfil=Object.assign({},state.perfil,perfil);
  return state;
}
function recordKey(r){
  var d=r.data||{};
  return (d.sigla||(d.orgao&&d.cargo?d.orgao+'|'+d.cargo:null)||d.titulo||d.prova||(d.cargo&&d.area?d.cargo+'|'+d.area:null)||d.enunciado||d.frente||(d.tema&&d.em?String(d.tema)+'|'+d.em:null)||d.nome||JSON.stringify(d).slice(0,120));
}

/* ---------- lógica das três fases (pura/testável) ---------- */
function parseRespostas(str){
  var out={};
  String(str||'').split(/[\s,;]+/).forEach(function(tok){
    var m=tok.match(/^(\d+)\s*[-.:)]\s*([A-Ea-eXx*])$/);
    if(m)out[Number(m[1])]=m[2].toUpperCase();
  });
  return out;
}
function gradeFolha(respostasStr,escolhas){
  var gab=parseRespostas(respostasStr),nums=Object.keys(gab).map(Number).sort(function(a,b){return a-b;});
  var acertos=0,erros=0,brancos=0,anuladas=[],detalhe=[];
  nums.forEach(function(n){
    var g=gab[n],e=escolhas?(Array.isArray(escolhas)?escolhas[n-1]:escolhas[n]):null;
    if(g==='X'||g==='*'){anuladas.push(n);detalhe.push({n:n,gabarito:g,escolha:e||null,status:'anulada'});return;}
    if(!e){brancos++;detalhe.push({n:n,gabarito:g,escolha:null,status:'branco'});}
    else if(String(e).toUpperCase()===g){acertos++;detalhe.push({n:n,gabarito:g,escolha:e,status:'acerto'});}
    else{erros++;detalhe.push({n:n,gabarito:g,escolha:e,status:'erro'});}
  });
  var validas=nums.length-anuladas.length;
  return {total:nums.length,validas:validas,acertos:acertos,erros:erros,brancos:brancos,
    anuladas:anuladas,percentual:validas?Math.round(acertos/validas*100):0,detalhe:detalhe};
}
/* Certo/errado estilo Cebraspe: itens {afirmacaoCorreta:bool}, escolhas 'C'/'E'/null.
   Penalidade clássica: uma errada anula uma certa; branco não pontua. */
function gradeCertoErrado(itens,escolhas){
  var acertos=0,erros=0,brancos=0,detalhe=[];
  itens.forEach(function(it,i){
    var e=escolhas?escolhas[i]:null;
    var gab=it.afirmacaoCorreta?'C':'E';
    var status=!e?'branco':(e===gab?'acerto':'erro');
    if(status==='acerto')acertos++;else if(status==='erro')erros++;else brancos++;
    detalhe.push({escolha:e||null,gabarito:gab,correta:status==='acerto',status:status});
  });
  var liquida=acertos-erros;
  return {total:itens.length,acertos:acertos,erros:erros,brancos:brancos,
    notaBruta:acertos,notaLiquida:liquida,
    percentual:itens.length?Math.round(liquida/itens.length*100):0,detalhe:detalhe};
}
/* Revisão espaçada avançada: 0 esqueci, 1 difícil, 2 bom, 3 fácil. */
function nextReviewGrade(card,grade,now){
  if(now==null)now=Date.now();
  var nivel=card.nivel||0,dias;
  if(grade===0){nivel=0;dias=0;}
  else if(grade===1){dias=1;}
  else if(grade===2){nivel=Math.min(nivel+1,REVIEW_DAYS.length);dias=REVIEW_DAYS[Math.min(Math.max(nivel-1,0),REVIEW_DAYS.length-1)];}
  else{nivel=Math.min(nivel+2,REVIEW_DAYS.length);dias=REVIEW_DAYS[Math.min(Math.max(nivel-1,0),REVIEW_DAYS.length-1)];}
  return {nivel:nivel,proximaRevisao:now+dias*864e5,revisoes:(card.revisoes||0)+1,ultimaNota:grade};
}
function diagnosticLevel(pct,total){
  if(!total)return 'sem dados';
  if(pct<50)return 'iniciante';
  if(pct<75)return 'intermediário';
  return 'avançado';
}
function daysUntil(dateStr,now){
  if(!dateStr)return null;
  var p=String(dateStr).slice(0,10).split('-');
  if(p.length!==3)return null;
  var alvo=new Date(Number(p[0]),Number(p[1])-1,Number(p[2]));
  var hoje=now?new Date(now):new Date();hoje.setHours(0,0,0,0);
  return Math.round((alvo-hoje)/864e5);
}
/* Plano automático: distribui disciplinas (fracas primeiro) nos dias até a prova. */
function buildAutoPlan(opts){
  var disciplinas=opts.disciplinas||[],inicio=opts.inicio,fim=opts.dataProva;
  var horasDia=Math.max(1,Number(opts.horasDia)||2);
  var d0=new Date(inicio+'T00:00:00'),d1=new Date(fim+'T00:00:00');
  var totalDias=Math.floor((d1-d0)/864e5);
  if(totalDias<1||!disciplinas.length)return [];
  var ordenadas=disciplinas.slice().sort(function(a,b){return (a.pct==null?50:a.pct)-(b.pct==null?50:b.pct);});
  var tarefas=[],dia=0,idx=0;
  while(dia<totalDias){
    var data=new Date(d0.getTime()+dia*864e5);
    var key=todayKey(data);
    var restantes=horasDia,guard=0;
    while(restantes>0&&guard<4){
      var disc=ordenadas[idx%ordenadas.length];idx++;guard++;
      var horas=Math.min(restantes,2);
      tarefas.push({titulo:'Estudar '+disc.nome+' ('+horas+'h) + questões comentadas',
        disciplina:disc.nome,data:key,feita:false,origem:'plano-automatico',horas:horas});
      restantes-=horas;
    }
    dia++;
    if(tarefas.length>400)break;
  }
  return tarefas;
}
/* Redistribui tarefas atrasadas não feitas para os próximos dias. */
function redistributeTasks(tarefas,hojeKey,porDia){
  porDia=Math.max(1,porDia||2);
  var atrasadas=tarefas.filter(function(t){return !t.data.feita&&t.data.data&&t.data.data<hojeKey;});
  var base=new Date(hojeKey+'T00:00:00');
  atrasadas.forEach(function(t,i){
    var dia=Math.floor(i/porDia);
    t.data.data=todayKey(new Date(base.getTime()+dia*864e5));
  });
  return atrasadas.length;
}
/* Previsão de desempenho (estimativa, nunca promessa). */
function forecast(stats,metaPct){
  metaPct=metaPct||70;
  if(!stats||!stats.total)return null;
  var faltam=Math.max(0,Math.ceil((metaPct/100*stats.total-stats.acertos)/(1-metaPct/100||1)));
  return {atual:stats.percentual,meta:metaPct,questoesParaMeta:faltam,
    rotulo:'Estimativa baseada só nas suas respostas registradas; não é garantia de aprovação.'};
}
/* Migração/semeadura: acrescenta referências novas e atualiza as existentes
   preservando marcações do usuário; nunca duplica nem apaga progresso. */
var USER_FLAGS=['favorita','feita','tentativa','feitaEm','revisar','acompanhando','topicosFeitos','anotacoes','marcacoes'];
function mergeSeed(state,seed){
  var byId={};state.records.forEach(function(r){byId[r.id]=r;});
  var added=0,updated=0;
  (seed||[]).forEach(function(s){
    var cur=byId[s.id];
    if(!cur){
      var rec={id:s.id,kind:s.kind,data:JSON.parse(JSON.stringify(s.data))};
      state.records.push(rec);byId[s.id]=rec;added++;
    }else if(cur.kind===s.kind){
      var flags={};
      USER_FLAGS.forEach(function(f){if(cur.data[f]!=null)flags[f]=cur.data[f];});
      cur.data=Object.assign({},JSON.parse(JSON.stringify(s.data)),flags);
      updated++;
    }
  });
  return {added:added,updated:updated};
}

if(typeof module!=='undefined'&&module.exports){
  module.exports={uid:uid,todayKey:todayKey,shuffle:shuffle,gradeAnswers:gradeAnswers,
    computeStats:computeStats,nextReview:nextReview,buildBackup:buildBackup,
    parseBackup:parseBackup,applyBackup:applyBackup,recordKey:recordKey,
    parseRespostas:parseRespostas,gradeFolha:gradeFolha,gradeCertoErrado:gradeCertoErrado,
    nextReviewGrade:nextReviewGrade,diagnosticLevel:diagnosticLevel,daysUntil:daysUntil,
    buildAutoPlan:buildAutoPlan,redistributeTasks:redistributeTasks,forecast:forecast,mergeSeed:mergeSeed};
}

/* ---------- estado ---------- */
var LS_KEY='estudoConcursosV1';
var STARTER_FLASHCARDS=[
 ['Quais são os princípios expressos da Administração Pública (art. 37 da CF)?','Legalidade, impessoalidade, moralidade, publicidade e eficiência (LIMPE).'],
 ['O que é o princípio da legalidade para a Administração?','A Administração só pode fazer o que a lei autoriza; ao particular, é permitido tudo o que a lei não proíbe.'],
 ['Quais são os direitos sociais do art. 6º da CF?','Educação, saúde, alimentação, trabalho, moradia, transporte, lazer, segurança, previdência social, proteção à maternidade e à infância e assistência aos desamparados.'],
 ['Diferença entre ato vinculado e ato discricionário?','No vinculado, a lei define todos os elementos e não há margem de escolha; no discricionário, a lei deixa margem de conveniência e oportunidade, dentro dos limites legais.'],
 ['O que é crase?','Fusão da preposição "a" com o artigo "a(s)" ou com o "a" de pronomes demonstrativos, indicada pelo acento grave: "à".'],
 ['Quando se usa "porquê" junto e com acento?','Como substantivo, equivalente a "motivo": "Não sei o porquê da demora."'],
 ['Quanto é 15% de 240?','36. (240 × 0,15 = 36)'],
 ['O que é uma função do 1º grau?','Função da forma f(x)=ax+b, com a≠0; seu gráfico é uma reta.'],
 ['O que faz o atalho Ctrl+Z?','Desfaz a última ação (na maioria dos programas).'],
 ['O que é phishing?','Golpe em que mensagens ou sites falsos tentam roubar dados pessoais, senhas ou dados bancários.'],
 ['O que é tabela de temporalidade em arquivologia?','Instrumento que define prazos de guarda e a destinação final (eliminação ou guarda permanente) dos documentos.'],
 ['Quais são os elementos do ato administrativo?','Competência, finalidade, forma, motivo e objeto (COFIFOMOB).']
];
function defaultState(){
  var records=(typeof SEED_RECORDS!=='undefined'?SEED_RECORDS:[]).map(function(r){
    return {id:r.id,kind:r.kind,data:JSON.parse(JSON.stringify(r.data))};
  });
  STARTER_FLASHCARDS.forEach(function(f,i){
    records.push({id:'seed-flashcard-'+(i+1),kind:'flashcard',data:{frente:f[0],verso:f[1],disciplina:'Geral',nivel:0,proximaRevisao:0,revisoes:0,origem:'inicial'}});
  });
  return {v:2,seedVersion:2,records:records,answers:{},
    perfil:{nome:'',objetivo:'',escolaridade:'',area:'',metaDiaria:20,tema:'light',
      foto:'',concursoAlvo:'',nivel:'',fonteEscala:1,altoContraste:false,modoFoco:false,
      notificacoes:false,backupAutomatico:true,horasDia:2}};
}
var state=null;
function loadState(){
  try{var raw=localStorage.getItem(LS_KEY);if(raw)state=JSON.parse(raw);}catch(e){}
  if(!state||!Array.isArray(state.records))state=defaultState();
  state.answers=state.answers||{};
  var perfilPadrao=defaultState().perfil;
  state.perfil=Object.assign(perfilPadrao,state.perfil||{});
  /* Migração 1.0.0 -> 2.0.0: acrescenta referências novas (editais, provas,
     lei seca) e atualiza as existentes sem apagar progresso nem duplicar. */
  if(typeof SEED_RECORDS!=='undefined'){
    mergeSeed(state,SEED_RECORDS);
    if(!state.records.some(function(r){return r.kind==='flashcard';})){
      STARTER_FLASHCARDS.forEach(function(f,i){
        state.records.push({id:'seed-flashcard-'+(i+1),kind:'flashcard',
          data:{frente:f[0],verso:f[1],disciplina:'Geral',nivel:0,proximaRevisao:0,revisoes:0,origem:'inicial'}});
      });
    }
  }
  state.v=2;state.seedVersion=2;
  saveState();
}
function saveState(){
  try{
    var texto=JSON.stringify(state);
    localStorage.setItem(LS_KEY,texto);
    /* Backup automático local (uma cópia por dia, no próprio aparelho). */
    if(state.perfil&&state.perfil.backupAutomatico!==false){
      var hoje=todayKey();
      if(localStorage.getItem(LS_KEY+'AutoBackupDia')!==hoje){
        localStorage.setItem(LS_KEY+'AutoBackup',texto);
        localStorage.setItem(LS_KEY+'AutoBackupDia',hoje);
      }
    }
  }catch(e){toast('Armazenamento cheio: exporte um backup.');}
}
function byKind(kind){return state.records.filter(function(r){return r.kind===kind;});}
function findRec(id){return state.records.find(function(r){return r.id===id;});}
function upsertRec(kind,data,id){
  if(id){var r=findRec(id);if(r){r.data=Object.assign({},r.data,data);saveState();return r;}}
  var rec={id:uid(),kind:kind,data:data};state.records.push(rec);saveState();return rec;
}
function deleteRec(id){state.records=state.records.filter(function(r){return r.id!==id;});saveState();}

/* ---------- utilidades de UI ---------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function $(sel){return document.querySelector(sel);}
function toast(msg){var t=$('#toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove('show');},2800);}
function openExternal(url){
  if(!url)return;
  if(window.AndroidBridge&&AndroidBridge.openUrl){AndroidBridge.openUrl(url);}
  else window.open(url,'_blank');
}
function fmtDate(ts){if(!ts)return '—';var d=new Date(ts);return d.toLocaleDateString('pt-BR');}
function uniq(arr){return Array.from(new Set(arr.filter(Boolean))).sort(function(a,b){return String(a).localeCompare(String(b),'pt-BR');});}
function optionsHtml(values,current,allLabel){
  var h='<option value="">'+esc(allLabel)+'</option>';
  values.forEach(function(v){h+='<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(v)+'</option>';});
  return h;
}

/* ---------- navegação ---------- */
var PAGES=[
 ['painel','Painel','⌂'],['questoes','Questões','✎'],['simulados','Simulados','◷'],
 ['diagnostico','Diagnóstico','◎'],['provas','Provas anteriores','▤'],['gabaritos','Gabaritos','✓'],
 ['concursos','Editais e concursos','▧'],['bancas','Bancas','⚖'],['cargos','Áreas e cargos','▦'],
 ['plano','Plano de estudos','☑'],['flashcards','Flashcards','▭'],['discursiva','Discursiva e redação','✍'],
 ['leiseca','Lei seca','§'],['erros','Caderno de erros','✕'],['desempenho','Desempenho','↗'],
 ['biblioteca','Biblioteca','▥'],['busca','Busca global','⌕'],['perfil','Perfil e backup','⚙']
];
var page='painel';
var filters={};
var sim=null; /* simulado em andamento */
var pomodoro={mode:'foco',seconds:25*60,running:false,timer:null};
function nav(p){page=p;render();}
function render(){
  var title=page==='folha'?'Folha de respostas':((PAGES.find(function(x){return x[0]===page;})||[])[1]||'Painel');
  $('#pageTitle').textContent=title;
  $('#nav').innerHTML=PAGES.map(function(p){
    return '<button data-nav="'+p[0]+'" class="'+(page===p[0]?'active':'')+'"><span>'+p[2]+'</span>'+p[1]+'</button>';
  }).join('');
  var bottom=[['painel','⌂','Painel'],['questoes','✎','Questões'],['simulados','◷','Simulados'],['provas','▤','Provas'],['mais','☰','Mais']];
  var bn=document.querySelector('.bottomnav');
  if(!bn){bn=document.createElement('nav');bn.className='bottomnav';document.body.appendChild(bn);}
  bn.innerHTML=bottom.map(function(b){
    var active=page===b[0]||(b[0]==='mais'&&['painel','questoes','simulados','provas'].indexOf(page)<0);
    return '<button data-nav="'+b[0]+'" class="'+(active?'active':'')+'"><span class="ic">'+b[1]+'</span>'+b[2]+'</button>';
  }).join('');
  document.documentElement.setAttribute('data-theme',state.perfil.tema||'light');
  document.documentElement.classList.toggle('contraste',!!state.perfil.altoContraste);
  document.body.classList.toggle('foco',!!state.perfil.modoFoco);
  document.documentElement.style.fontSize=(15*(Number(state.perfil.fonteEscala)||1))+'px';
  atualizarWidget();
  var views={painel:vPainel,questoes:vQuestoes,simulados:vSimulados,diagnostico:vDiagnostico,
    provas:vProvas,folha:vFolha,gabaritos:vGabaritos,
    bancas:vBancas,cargos:vCargos,concursos:vConcursos,plano:vPlano,flashcards:vFlashcards,
    discursiva:vDiscursiva,leiseca:vLeiSeca,
    erros:vErros,desempenho:vDesempenho,biblioteca:vBiblioteca,busca:vBusca,perfil:vPerfil,mais:vMais};
  $('#content').innerHTML=(views[page]||vPainel)();
  window.scrollTo(0,0);
  if(page==='simulados'&&sim&&!sim.finished)startSimTimer();
  if(page==='plano')paintPomodoro();
}
function vMais(){
  return '<div class="menu-grid">'+PAGES.filter(function(p){
    return ['painel','questoes','simulados','provas'].indexOf(p[0])<0;
  }).map(function(p){
    return '<button data-nav="'+p[0]+'"><span class="ic">'+p[2]+'</span>'+p[1]+'</button>';
  }).join('')+'</div>';
}
function statCard(label,value,sub){
  return '<div class="card"><div class="label">'+esc(label)+'</div><div class="value">'+esc(value)+'</div>'+
    (sub?'<div class="label">'+esc(sub)+'</div>':'')+'</div>';
}

function fmtDataBR(iso){return iso?String(iso).slice(0,10).split('-').reverse().join('/'):'—';}
function prazoTag(iso,rotulo){
  var d=daysUntil(iso);if(d==null)return '';
  var txt=d<0?rotulo+' encerrado há '+(-d)+' dia(s)':d===0?rotulo+' é HOJE':rotulo+' em '+d+' dia(s)';
  return '<span class="tag '+(d>=0&&d<=7?'red-tag':d>=0&&d<=30?'gold':'')+'">'+txt+' • '+fmtDataBR(iso)+'</span>';
}
function alertasPrazos(){
  var out=[];
  byKind('concurso').forEach(function(c){
    var d=c.data;
    [['inscricaoFim','Fim das inscrições'],['dataProva','Prova']].forEach(function(par){
      var dias=daysUntil(d[par[0]]);
      if(dias!=null&&dias>=0&&dias<=14)
        out.push({dias:dias,texto:par[1]+': '+(d.orgao||'Concurso')+' — '+(dias===0?'hoje':'em '+dias+' dia(s)')+' ('+fmtDataBR(d[par[0]])+')'});
    });
  });
  return out.sort(function(a,b){return a.dias-b.dias;});
}
function atualizarWidget(){
  try{
    if(window.AndroidBridge&&AndroidBridge.updateWidget){
      var st=computeStats(state.records,state.answers);
      var rev=byKind('flashcard').filter(function(c){return (c.data.proximaRevisao||0)<=Date.now();}).length;
      var al=alertasPrazos();
      AndroidBridge.updateWidget(st.hoje,Number(state.perfil.metaDiaria)||20,rev,
        al.length?al[0].texto:'Sem prazo próximo');
    }
  }catch(e){}
}
function barrasHtml(obj){
  return Object.keys(obj).sort().map(function(k){
    var v=obj[k],pct=v.total?Math.round(v.acertos/v.total*100):0;
    return '<div class="kv"><span>'+esc(k)+'</span><b>'+v.acertos+'/'+v.total+' ('+pct+'%)</b></div>'+
      '<div class="bar"><i style="width:'+pct+'%" class="'+(pct<50?'over':pct<70?'warn':'')+'"></i></div>';
  }).join('');
}

function vPainel(){
  var st=computeStats(state.records,state.answers);
  var meta=Number(state.perfil.metaDiaria)||20;
  var pct=Math.min(100,Math.round(st.hoje/meta*100));
  var tarefas=byKind('tarefa').filter(function(t){return !t.data.feita;})
    .sort(function(a,b){return String(a.data.data||'9999').localeCompare(String(b.data.data||'9999'));}).slice(0,5);
  var sims=byKind('simulado').slice(-3).reverse();
  var cards=byKind('flashcard').filter(function(c){return (c.data.proximaRevisao||0)<=Date.now();}).length;
  var h='<div class="hero"><div class="label">Meta de hoje</div><div class="value">'+st.hoje+' / '+meta+' questões</div>'+
    '<div class="bar" style="background:rgba(255,255,255,.2)"><i style="width:'+pct+'%;background:var(--gold)"></i></div>'+
    '<div class="sub">Sequência de estudo: <b>'+st.sequencia+' dia(s)</b> • '+cards+' flashcard(s) para revisar</div></div>';
  h+='<div class="cards">'+
    statCard('Questões respondidas',st.total,st.acertos+' acertos')+
    statCard('Aproveitamento',st.total?st.percentual+'%':'—','só das suas respostas reais')+
    statCard('Banco de questões',byKind('questao').length,'treino original comentado')+
    statCard('Provas oficiais',byKind('prova').length,'com gabarito verificado')+'</div>';
  var alertas=alertasPrazos();
  if(alertas.length)
    h+='<div class="notice alerta"><b>⚠ Prazos próximos</b><br>'+
      alertas.slice(0,4).map(function(a){return esc(a.texto);}).join('<br>')+'</div>';
  var alvo=state.perfil.concursoAlvo?findRec(state.perfil.concursoAlvo):null;
  if(alvo)
    h+='<div class="notice">Concurso-alvo: <b>'+esc(alvo.data.orgao||'')+'</b> — '+esc(alvo.data.cargo||'')+' '+
      prazoTag(alvo.data.dataProva,'Prova')+' '+prazoTag(alvo.data.inscricaoFim,'Inscrições até')+'</div>';
  h+='<div class="toolbar"><button class="btn gold" data-nav="questoes">Responder questões</button>'+
     '<button class="btn" data-nav="simulados">Novo simulado</button>'+
     '<button class="btn light" data-nav="diagnostico">Diagnóstico</button>'+
     '<button class="btn light" data-nav="concursos">Editais abertos</button>'+
     '<button class="btn light" data-nav="flashcards">Revisar flashcards ('+cards+')</button></div>';
  if(st.total)
    h+='<div class="panel"><div class="head"><h2>Aproveitamento por disciplina</h2>'+
       '<button class="btn small light" data-nav="desempenho">Detalhes</button></div>'+
       barrasHtml(st.porDisciplina)+'</div>';
  h+='<div class="grid2"><div class="panel"><div class="head"><h2>Próximas tarefas</h2>'+
     '<button class="btn small light" data-nav="plano">Plano</button></div>'+
     (tarefas.length?tarefas.map(function(t){
       return '<div class="row"><div class="grow"><b>'+esc(t.data.titulo)+'</b><div class="label">'+
         esc(t.data.disciplina||'')+(t.data.data?' • '+esc(t.data.data.split('-').reverse().join('/')):'')+'</div></div></div>';
     }).join(''):'<div class="empty">Nenhuma tarefa pendente. Crie seu plano de estudos.</div>')+'</div>';
  h+='<div class="panel"><div class="head"><h2>Últimos simulados</h2>'+
     '<button class="btn small light" data-nav="desempenho">Desempenho</button></div>'+
     (sims.length?sims.map(function(s){
       return '<div class="row"><div class="grow"><b>'+esc(s.data.titulo||'Simulado')+'</b><div class="label">'+
         fmtDate(s.data.em)+' • '+s.data.acertos+'/'+s.data.total+' ('+s.data.percentual+'%)</div></div></div>';
     }).join(''):'<div class="empty">Nenhum simulado ainda.</div>')+'</div></div>';
  return h;
}

/* ---------- bancas / cargos ---------- */
function vBancas(){
  var f=filters.bancas||(filters.bancas={q:''});
  var list=byKind('banca').filter(function(b){
    return !f.q||(b.data.sigla+' '+b.data.nome).toLowerCase().indexOf(f.q.toLowerCase())>=0;
  });
  var h='<div class="toolbar"><input id="f-q" placeholder="Buscar banca…" value="'+esc(f.q)+'">'+
    '<button class="btn gold" data-act="banca-nova">+ Banca</button></div>'+
    '<p class="muted small-txt">Catálogo expansível com '+byKind('banca').length+' bancas. Toque para ver o perfil de cobrança.</p>';
  h+=list.map(function(b){
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(b.data.sigla)+
      ' <span class="muted" style="font-weight:400">— '+esc(b.data.nome)+'</span></h3>'+
      '<span><button class="btn small light" data-act="banca-editar" data-id="'+b.id+'">Editar</button> '+
      '<button class="btn small red" data-act="rec-excluir" data-id="'+b.id+'">Excluir</button></span></div>'+
      '<span class="tag gold">'+esc(b.data.formato||'')+'</span><span class="tag">'+esc(b.data.abrangencia||'')+'</span>'+
      '<span class="tag">Penalidade: '+esc(b.data.penalidade||'—')+'</span>'+
      '<p style="margin:8px 0 4px">'+esc(b.data.perfil||'')+'</p>'+
      '<div class="label">Disciplinas frequentes: '+esc(b.data.disciplinas||'')+'</div></div>';
  }).join('')||'<div class="empty">Nenhuma banca encontrada.</div>';
  return h;
}
function vCargos(){
  var f=filters.cargos||(filters.cargos={q:'',area:''});
  var areas=uniq(byKind('cargo').map(function(c){return c.data.area;}));
  var list=byKind('cargo').filter(function(c){
    return (!f.area||c.data.area===f.area)&&
      (!f.q||(c.data.cargo+' '+c.data.area).toLowerCase().indexOf(f.q.toLowerCase())>=0);
  });
  var h='<div class="toolbar"><input id="f-q" placeholder="Buscar cargo…" value="'+esc(f.q)+'">'+
    '<select id="f-area">'+optionsHtml(areas,f.area,'Todas as áreas')+'</select>'+
    '<button class="btn gold" data-act="cargo-novo">+ Cargo</button></div>';
  h+=list.map(function(c){
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(c.data.cargo)+'</h3>'+
      '<span><button class="btn small light" data-act="cargo-editar" data-id="'+c.id+'">Editar</button> '+
      '<button class="btn small red" data-act="rec-excluir" data-id="'+c.id+'">Excluir</button></span></div>'+
      '<span class="tag gold">'+esc(c.data.area||'')+'</span><span class="tag">'+esc(c.data.escolaridade||'')+'</span>'+
      '<div class="label" style="margin-top:6px">Disciplinas-base: '+esc(c.data.disciplinas||'')+'</div>'+
      (c.data.observacoes?'<p class="small-txt">'+esc(c.data.observacoes)+'</p>':'')+'</div>';
  }).join('')||'<div class="empty">Nenhum cargo encontrado.</div>';
  return h;
}

/* ---------- concursos / editais ---------- */
function vConcursos(){
  var f=filters.concursos||(filters.concursos={q:'',banca:'',area:'',uf:'',status:''});
  var todos=byKind('concurso');
  var list=todos.filter(function(c){
    var d=c.data;
    return (!f.banca||d.banca===f.banca)&&(!f.area||d.area===f.area)&&
      (!f.uf||d.uf===f.uf)&&(!f.status||d.status===f.status)&&
      (!f.q||((d.orgao||'')+' '+(d.cargo||'')+' '+(d.banca||'')).toLowerCase().indexOf(f.q.toLowerCase())>=0);
  }).sort(function(a,b){
    return String(a.data.inscricaoFim||'9999').localeCompare(String(b.data.inscricaoFim||'9999'));
  });
  var verificados=todos.filter(function(c){return c.data.origem==='edital-verificado';}).length;
  var h='<div class="notice"><b>'+verificados+' editais verificados em fontes oficiais</b> (conferidos em 27/12/2026), '+
    'com prazos e contagem regressiva. Confirme sempre no edital oficial antes de se inscrever — '+
    'o aplicativo é offline e não atualiza sozinho.</div>';
  h+='<div class="toolbar"><input id="f-q" placeholder="Buscar órgão, cargo ou banca…" value="'+esc(f.q)+'">'+
    '<select id="f-banca">'+optionsHtml(uniq(todos.map(function(c){return c.data.banca;})),f.banca,'Todas as bancas')+'</select>'+
    '<select id="f-area">'+optionsHtml(uniq(todos.map(function(c){return c.data.area;})),f.area,'Todas as áreas')+'</select>'+
    '<select id="f-uf">'+optionsHtml(uniq(todos.map(function(c){return c.data.uf;})),f.uf,'Todas as UFs')+'</select>'+
    '<select id="f-status">'+optionsHtml(uniq(todos.map(function(c){return c.data.status;})),f.status,'Todos os status')+'</select>'+
    '<button class="btn gold" data-act="concurso-novo">+ Concurso</button></div>';
  h+='<p class="muted small-txt">'+list.length+' concurso(s) encontrado(s), ordenados pelo fim das inscrições.</p>';
  h+=list.map(function(c){
    var d=c.data;
    var topicos=Array.isArray(d.topicos)?d.topicos:String(d.topicos||'').split('\n').filter(Boolean);
    var feitos=(d.topicosFeitos||[]).length;
    var alvo=state.perfil.concursoAlvo===c.id;
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(d.orgao||'Concurso')+
      (d.cargo?' — '+esc(d.cargo):'')+'</h3><span>'+
      '<button class="btn small '+(alvo?'gold':'light')+'" data-act="concurso-alvo" data-id="'+c.id+'">'+(alvo?'★ Alvo':'☆ Definir alvo')+'</button> '+
      '<button class="btn small '+(d.acompanhando?'gold':'light')+'" data-act="concurso-acompanhar" data-id="'+c.id+'">'+(d.acompanhando?'Acompanhando':'Acompanhar')+'</button> '+
      '<button class="btn small light" data-act="concurso-editar" data-id="'+c.id+'">Editar</button> '+
      '<button class="btn small red" data-act="rec-excluir" data-id="'+c.id+'">Excluir</button></span></div>'+
      '<span class="tag gold">'+esc(d.banca||'Banca a definir')+'</span>'+
      (d.area?'<span class="tag">'+esc(d.area)+'</span>':'')+
      (d.uf?'<span class="tag">'+esc(d.uf)+'</span>':'')+
      (d.status?'<span class="tag green">'+esc(d.status)+'</span>':'')+
      (d.origem==='edital-verificado'?'<span class="tag green">Verificado na fonte oficial</span>':'')+
      '<div style="margin-top:6px">'+prazoTag(d.inscricaoFim,'Inscrições até')+' '+prazoTag(d.dataProva,'Prova')+'</div>'+
      '<div class="kv"><span>Vagas</span><b>'+esc(d.vagas||'—')+'</b></div>'+
      '<div class="kv"><span>Salário</span><b>'+esc(d.salario||'—')+'</b></div>'+
      '<div class="kv"><span>Escolaridade</span><b>'+esc(d.escolaridade||'—')+'</b></div>'+
      (d.taxa?'<div class="kv"><span>Taxa de inscrição</span><b>'+esc(d.taxa)+'</b></div>':'')+
      '<div class="kv"><span>Inscrições</span><b>'+fmtDataBR(d.inscricaoInicio)+' a '+fmtDataBR(d.inscricaoFim)+'</b></div>'+
      '<div class="kv"><span>Data da prova</span><b>'+fmtDataBR(d.dataProva)+'</b></div>'+
      (d.cidadeUf?'<div class="kv"><span>Local</span><b>'+esc(d.cidadeUf)+'</b></div>':'')+
      (d.observacoes?'<p class="small-txt">'+esc(d.observacoes)+'</p>':'')+
      (d.fonte?'<div class="label">Fonte: '+esc(d.fonte)+(d.verificadaEm?' • verificado em '+fmtDataBR(d.verificadaEm):'')+'</div>':'')+
      '<div class="toolbar">'+
      (d.linkOficial?'<button class="btn small" data-act="abrir" data-url="'+esc(d.linkOficial)+'">Página oficial / inscrição</button>':'')+
      (d.linkOrgao?'<button class="btn small light" data-act="abrir" data-url="'+esc(d.linkOrgao)+'">Edital no órgão/DOU</button>':'')+
      (d.linkEdital?'<button class="btn small" data-act="abrir" data-url="'+esc(d.linkEdital)+'">Abrir edital oficial</button>':'')+
      '</div>'+
      (topicos.length?'<h3 style="margin:12px 0 4px">Edital verticalizado ('+feitos+'/'+topicos.length+')</h3>'+
        '<div class="bar"><i style="width:'+Math.round(feitos/topicos.length*100)+'%"></i></div>'+
        topicos.map(function(t,i){
          var done=(d.topicosFeitos||[]).indexOf(i)>=0;
          return '<label class="check"><input type="checkbox" data-act-change="topico" data-id="'+c.id+'" data-i="'+i+'"'+(done?' checked':'')+'><span class="'+(done?'done':'')+'">'+esc(t)+'</span></label>';
        }).join(''):'')+'</div>';
  }).join('')||'<div class="empty">Nenhum concurso com esses filtros.</div>';
  return h;
}

/* ---------- provas e gabaritos ---------- */
function provaLinks(d){
  var out=[];
  if(d.linkProva)out.push(['Caderno da prova',d.linkProva]);
  if(d.linkProvaBasicos)out.push(['Caderno (básicos)',d.linkProvaBasicos]);
  if(d.linkGabaritoOficial)out.push(['Gabarito '+(d.tipoGabarito||'oficial').toLowerCase(),d.linkGabaritoOficial]);
  if(d.linkGabaritoPreliminar)out.push(['Gabarito preliminar',d.linkGabaritoPreliminar]);
  if(d.linkGabaritoBasicos)out.push(['Gabarito (básicos)',d.linkGabaritoBasicos]);
  if(d.paginaOficial)out.push(['Página oficial',d.paginaOficial]);
  return out;
}
function vProvas(){
  var f=filters.provas||(filters.provas={q:'',banca:'',area:'',ano:''});
  var provas=byKind('prova');
  var list=provas.filter(function(p){
    var d=p.data;
    return (!f.banca||d.banca===f.banca)&&(!f.area||d.area===f.area)&&
      (!f.ano||String(d.ano)===String(f.ano))&&
      (!f.q||(d.titulo+' '+d.orgao+' '+d.cargo).toLowerCase().indexOf(f.q.toLowerCase())>=0);
  });
  var h='<div class="notice">Acervo inicial com '+provas.length+' provas oficiais verificadas na fonte da banca, '+
    'com gabarito do mesmo cargo. Os arquivos abrem no navegador. Bancas que só liberam o caderno na área do '+
    'candidato ou por link temporário ficaram fora — nada foi inventado.</div>';
  h+='<div class="toolbar"><input id="f-q" placeholder="Buscar órgão ou cargo…" value="'+esc(f.q)+'">'+
    '<select id="f-banca">'+optionsHtml(uniq(provas.map(function(p){return p.data.banca;})),f.banca,'Todas as bancas')+'</select>'+
    '<select id="f-area">'+optionsHtml(uniq(provas.map(function(p){return p.data.area;})),f.area,'Todas as áreas')+'</select>'+
    '<select id="f-ano">'+optionsHtml(uniq(provas.map(function(p){return String(p.data.ano);})).reverse(),f.ano,'Todos os anos')+'</select></div>';
  h+='<p class="muted small-txt">'+list.length+' prova(s) encontrada(s).</p>';
  var porBanca={},porArea={},comFolha=0;
  provas.forEach(function(p){
    porBanca[p.data.banca]=(porBanca[p.data.banca]||0)+1;
    porArea[p.data.area]=(porArea[p.data.area]||0)+1;
    if(gabaritoDaProva(p))comFolha++;
  });
  h+='<details class="panel" style="margin:10px 0"><summary><b>Estatísticas de cobrança da amostra</b> '+
    '(amostra de '+provas.length+' provas oficiais catalogadas — não é o universo de todas as provas)</summary>'+
    '<h3>Provas por banca</h3>'+Object.keys(porBanca).sort().map(function(b){
      return '<div class="kv"><span>'+esc(b)+'</span><b>'+porBanca[b]+' ('+Math.round(porBanca[b]/provas.length*100)+'%)</b></div>';}).join('')+
    '<h3>Provas por área</h3>'+Object.keys(porArea).sort().map(function(b){
      return '<div class="kv"><span>'+esc(b)+'</span><b>'+porArea[b]+' ('+Math.round(porArea[b]/provas.length*100)+'%)</b></div>';}).join('')+
    '<p class="label">'+comFolha+' prova(s) têm a sequência oficial do gabarito para correção automática na folha de respostas. '+
    'FGV, FCC, AOCP e Consulplan não liberaram par público confirmável de caderno + gabarito nos casos conferidos.</p></details>';
  h+=list.map(function(p){
    var d=p.data;
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(d.titulo||((d.orgao||'')+' — '+(d.cargo||'')))+'</h3>'+
      '<button class="btn small '+(d.favorita?'gold':'light')+'" data-act="prova-fav" data-id="'+p.id+'">'+(d.favorita?'★ Favorita':'☆ Favoritar')+'</button></div>'+
      '<span class="tag gold">'+esc(d.banca)+'</span><span class="tag">'+esc(d.area||'')+'</span>'+
      '<span class="tag">'+esc(d.ano||'')+'</span><span class="tag green">Gabarito '+esc((d.tipoGabarito||'oficial').toLowerCase())+'</span>'+
      (d.feita?'<span class="tag green">Feita'+(d.tentativa?' • '+esc(d.tentativa):'')+'</span>':'')+
      '<div class="label" style="margin-top:6px">Fonte: '+esc(d.fonte||'')+' • '+esc(d.verificacao||'')+
      (d.verificadaEm?' em '+esc(d.verificadaEm.split('-').reverse().join('/')):'')+'</div>'+
      (d.anuladas?'<div class="label">Anuladas: '+esc(d.anuladas)+'</div>':'')+
      (d.observacoes?'<p class="small-txt">'+esc(d.observacoes)+'</p>':'')+
      '<div class="toolbar">'+provaLinks(d).map(function(l){
        return '<button class="btn small" data-act="abrir" data-url="'+esc(l[1])+'">'+esc(l[0])+'</button>';
      }).join('')+
      (gabaritoDaProva(p)?'<button class="btn small gold" data-act="prova-folha" data-id="'+p.id+'">Folha de respostas (correção automática)</button>':'')+
      '<button class="btn small light" data-act="prova-feita" data-id="'+p.id+'">'+(d.feita?'Editar tentativa':'Registrar manualmente')+'</button></div></div>';
  }).join('')||'<div class="empty">Nenhuma prova com esses filtros.</div>';
  return h;
}

function gabaritoDaProva(p){
  return byKind('gabarito').find(function(g){
    return g.data.prova===p.data.titulo&&g.data.respostas&&Object.keys(parseRespostas(g.data.respostas)).length>=10;
  })||null;
}
var folha=null; /* {provaId, escolhas:{n:letra}, resultado} */
function vFolha(){
  if(!folha)return '<div class="empty">Escolha uma prova com correção automática.</div>'+
    '<div class="toolbar"><button class="btn" data-nav="provas">Ver provas</button></div>';
  var p=findRec(folha.provaId),g=p?gabaritoDaProva(p):null;
  if(!p||!g)return '<div class="empty">Prova ou gabarito não encontrado.</div>';
  var gab=parseRespostas(g.data.respostas);
  var nums=Object.keys(gab).map(Number).sort(function(a,b){return a-b;});
  var h='<div class="panel"><div class="head"><h2>'+esc(p.data.titulo)+'</h2>'+
    '<button class="btn small light" data-nav="provas">← Provas</button></div>'+
    '<p class="small-txt muted">Preencha a folha com as respostas que você marcou no caderno oficial. '+
    'A correção usa a sequência oficial do gabarito '+esc((g.data.tipo||'oficial').toLowerCase())+
    ' ('+esc(g.data.fonte||'')+'). Questões anuladas (X/*) ficam fora da conta.</p>'+
    '<div class="toolbar">'+provaLinks(p.data).map(function(l){
      return '<button class="btn small" data-act="abrir" data-url="'+esc(l[1])+'">'+esc(l[0])+'</button>';}).join('')+'</div></div>';
  if(folha.resultado){
    var r=folha.resultado;
    h+='<div class="hero"><div class="label">Correção automática pela sequência oficial</div>'+
      '<div class="value">'+r.acertos+' / '+r.validas+' válidas • '+r.percentual+'%</div>'+
      '<div class="sub">'+r.erros+' erro(s) • '+r.brancos+' em branco • '+r.anuladas.length+
      ' anulada(s) fora da conta'+(r.anuladas.length?' ('+r.anuladas.join(', ')+')':'')+'</div></div>';
  }
  h+='<div class="folha">'+nums.map(function(n){
    var det=folha.resultado?folha.resultado.detalhe.find(function(x){return x.n===n;}):null;
    return '<div class="folha-q '+(det?det.status:'')+'"><span class="n">'+n+'</span>'+
      LETRAS.map(function(L){
        var sel=folha.escolhas[n]===L;
        return '<button class="folha-alt'+(sel?' sel':'')+'" data-act="folha-marcar" data-n="'+n+'" data-letra="'+L+'">'+L+'</button>';
      }).join('')+
      (det?'<span class="label">'+(det.status==='anulada'?'anulada':'gab. '+det.gabarito)+'</span>':'')+'</div>';
  }).join('')+'</div>';
  h+='<div class="toolbar"><button class="btn gold" data-act="folha-corrigir">Corrigir pela sequência oficial</button>'+
    '<button class="btn light" data-act="folha-limpar">Limpar folha</button></div>';
  return h;
}

function vGabaritos(){
  var f=filters.gabaritos||(filters.gabaritos={q:'',banca:''});
  var gabs=byKind('gabarito');
  var list=gabs.filter(function(g){
    return (!f.banca||g.data.banca===f.banca)&&
      (!f.q||String(g.data.prova||'').toLowerCase().indexOf(f.q.toLowerCase())>=0);
  });
  var h='<div class="toolbar"><input id="f-q" placeholder="Buscar prova…" value="'+esc(f.q)+'">'+
    '<select id="f-banca">'+optionsHtml(uniq(gabs.map(function(g){return g.data.banca;})),f.banca,'Todas as bancas')+'</select>'+
    '<button class="btn gold" data-act="gabarito-novo">+ Gabarito</button></div>'+
    '<p class="muted small-txt">'+list.length+' gabarito(s). Preliminar, oficial e definitivo, sempre com a fonte.</p>';
  h+=list.map(function(g){
    var d=g.data;
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(d.prova||'Gabarito')+'</h3>'+
      '<span class="tag green">'+esc(d.tipo||'Oficial')+'</span></div>'+
      '<span class="tag gold">'+esc(d.banca||'')+'</span><span class="tag">'+esc(d.verificacao||'')+'</span>'+
      '<div class="label" style="margin-top:6px">Fonte: '+esc(d.fonte||'')+
      (d.verificadaEm?' • verificado em '+esc(d.verificadaEm.split('-').reverse().join('/')):'')+'</div>'+
      (d.anuladas?'<div class="label">Anuladas: '+esc(d.anuladas)+'</div>':'')+
      (d.respostas?'<p class="small-txt" style="word-break:break-all">'+esc(d.respostas)+'</p>':'')+
      (d.observacoes?'<p class="small-txt">'+esc(d.observacoes)+'</p>':'')+
      '<div class="toolbar">'+(d.link?'<button class="btn small" data-act="abrir" data-url="'+esc(d.link)+'">Abrir gabarito oficial</button>':'')+
      '<button class="btn small light" data-act="gabarito-editar" data-id="'+g.id+'">Editar</button>'+
      '<button class="btn small red" data-act="rec-excluir" data-id="'+g.id+'">Excluir</button></div></div>';
  }).join('')||'<div class="empty">Nenhum gabarito encontrado.</div>';
  return h;
}

/* ---------- questões ---------- */
var LETRAS=['A','B','C','D','E'];
function questaoCard(q,opts){
  opts=opts||{};
  var d=q.data,a=state.answers[q.id];
  var mostrar=opts.mostrarGabarito||(a&&opts.revelar!==false);
  var h='<div class="panel" style="margin:10px 0"><div class="head"><span>'+
    '<span class="tag gold">'+esc(d.disciplina)+'</span><span class="tag">'+esc(d.assunto||'')+'</span>'+
    '<span class="tag">'+esc(d.dificuldade||'')+'</span></span>'+
    '<button class="btn small '+(d.favorita?'gold':'light')+'" data-act="questao-fav" data-id="'+q.id+'">'+(d.favorita?'★':'☆')+'</button></div>'+
    '<p style="font-weight:650;margin:6px 0 10px">'+esc(d.enunciado)+'</p>';
  h+=(d.alternativas||[]).map(function(alt,i){
    var cls='alt';
    if(mostrar&&i===Number(d.gabarito))cls+=' certa';
    else if(mostrar&&a&&i===Number(a.escolha))cls+=' errada';
    else if(opts.escolha!=null&&i===Number(opts.escolha))cls+=' sel';
    return '<button class="'+cls+'" data-act="'+(opts.act||'questao-responder')+'" data-id="'+q.id+'" data-i="'+i+'">'+
      '<span class="letra">'+LETRAS[i]+'</span><span>'+esc(alt)+'</span></button>';
  }).join('');
  if(mostrar&&a){
    h+='<div class="comentario"><b>'+(a.correta?'✓ Você acertou.':'✕ Você errou.')+
      ' Gabarito: '+LETRAS[Number(d.gabarito)]+'.</b><br>'+esc(d.comentario||'')+
      '<div class="label" style="margin-top:6px">'+esc(d.fonte||'Questão de treino original (não oficial)')+'</div></div>';
  }
  return h+'</div>';
}
function filteredQuestoes(f){
  return byKind('questao').filter(function(q){
    var d=q.data,a=state.answers[q.id];
    if(f.disciplina&&d.disciplina!==f.disciplina)return false;
    if(f.dificuldade&&d.dificuldade!==f.dificuldade)return false;
    if(f.modo==='favoritas'&&!d.favorita)return false;
    if(f.modo==='erros'&&!(a&&!a.correta))return false;
    if(f.modo==='nao-respondidas'&&a)return false;
    if(f.q&&(d.enunciado+' '+d.assunto+' '+d.disciplina).toLowerCase().indexOf(f.q.toLowerCase())<0)return false;
    return true;
  });
}
function vQuestoes(){
  var f=filters.questoes||(filters.questoes={q:'',disciplina:'',dificuldade:'',modo:'',limite:10});
  var todas=byKind('questao');
  var list=filteredQuestoes(f);
  var dist={};todas.forEach(function(q){dist[q.data.disciplina]=(dist[q.data.disciplina]||0)+1;});
  var h='<div class="notice">Banco com <b>'+todas.length+' questões de treino originais comentadas</b> '+
    '(não são questões oficiais de banca). Toque numa alternativa para responder e ver o comentário.</div>';
  h+='<details class="panel" style="margin:10px 0"><summary><b>Distribuição por disciplina</b></summary>'+
    Object.keys(dist).sort().map(function(d){
      return '<div class="kv"><span>'+esc(d)+'</span><b>'+dist[d]+'</b></div>';
    }).join('')+'</details>';
  h+='<div class="toolbar"><input id="f-q" placeholder="Buscar enunciado ou assunto…" value="'+esc(f.q)+'">'+
    '<select id="f-disciplina">'+optionsHtml(uniq(todas.map(function(q){return q.data.disciplina;})),f.disciplina,'Todas as disciplinas')+'</select>'+
    '<select id="f-dificuldade">'+optionsHtml(['Fácil','Média','Difícil'],f.dificuldade,'Qualquer dificuldade')+'</select>'+
    '<select id="f-modo">'+optionsHtml(['favoritas','erros','nao-respondidas'],f.modo,'Todas')+'</select>'+
    '<button class="btn gold" data-act="questao-nova">+ Questão</button></div>';
  h+='<p class="muted small-txt">'+list.length+' questão(ões) com esses filtros.</p>';
  h+=list.slice(0,f.limite).map(function(q){return questaoCard(q);}).join('')||
    '<div class="empty">Nenhuma questão com esses filtros.</div>';
  if(list.length>f.limite)
    h+='<div class="toolbar" style="justify-content:center"><button class="btn" data-act="questoes-mais">Mostrar mais ('+(list.length-f.limite)+' restantes)</button></div>';
  return h;
}
var MOTIVOS_ERRO=['Conteúdo','Interpretação','Pegadinha da banca','Conta / cálculo','Tempo / pressa','Falta de atenção'];
function vErros(){
  var erros=byKind('questao').filter(function(q){
    var a=state.answers[q.id];return a&&!a.correta;
  });
  var porMotivo={};
  erros.forEach(function(q){
    var m=(state.answers[q.id]||{}).motivo||'Sem motivo registrado';
    porMotivo[m]=(porMotivo[m]||0)+1;
  });
  var h='<p class="muted small-txt">Questões que você errou, com o motivo do erro, para refazer até acertar. '+
    'Ao acertar, a questão sai do caderno.</p>';
  if(!erros.length)return h+'<div class="empty">Nenhum erro registrado. Responda questões ou faça um simulado.</div>';
  h+='<div class="panel"><div class="head"><h2>Motivos dos seus erros</h2>'+
    '<button class="btn small gold" data-act="erros-treino">Treino focado nos erros ('+erros.length+')</button></div>'+
    Object.keys(porMotivo).sort().map(function(m){
      return '<div class="kv"><span>'+esc(m)+'</span><b>'+porMotivo[m]+'</b></div>';}).join('')+'</div>';
  return h+erros.map(function(q){
    var a=state.answers[q.id];
    return questaoCard(q,{revelar:false})+
      '<div class="toolbar" style="margin:-4px 0 14px"><label class="label">Motivo do erro:</label>'+
      '<select data-act-change="erro-motivo" data-id="'+q.id+'"><option value="">— registrar —</option>'+
      MOTIVOS_ERRO.map(function(m){
        return '<option value="'+esc(m)+'"'+(a.motivo===m?' selected':'')+'>'+esc(m)+'</option>';}).join('')+
      '</select></div>';
  }).join('');
}

/* ---------- simulados ---------- */
function vSimulados(){
  if(sim&&!sim.finished)return vSimRun();
  if(sim&&sim.finished)return vSimResult();
  var f=filters.sim||(filters.sim={disciplina:'',dificuldade:'',qtd:20,minutos:60,formato:'multipla',minimoBloco:0,notaCorte:0});
  var todas=byKind('questao');
  var hist=byKind('simulado').slice().reverse();
  var h='<div class="panel"><div class="head"><h2>Montar simulado</h2></div>'+
    '<div class="formgrid">'+
    '<div class="field"><label>Disciplina</label><select id="sim-disciplina">'+
      optionsHtml(uniq(todas.map(function(q){return q.data.disciplina;})),f.disciplina,'Todas (misto)')+'</select></div>'+
    '<div class="field"><label>Dificuldade</label><select id="sim-dificuldade">'+
      optionsHtml(['Fácil','Média','Difícil'],f.dificuldade,'Qualquer')+'</select></div>'+
    '<div class="field"><label>Quantidade de questões (máx. 300)</label>'+
      '<input id="sim-qtd" type="number" min="1" max="300" value="'+f.qtd+'"></div>'+
    '<div class="field"><label>Tempo (minutos)</label>'+
      '<input id="sim-minutos" type="number" min="1" max="600" value="'+f.minutos+'"></div>'+
    '<div class="field"><label>Formato fiel à banca</label><select id="sim-formato">'+
      '<option value="multipla"'+(f.formato!=='certo-errado'?' selected':'')+'>Múltipla escolha (FGV/FCC/Vunesp/Quadrix…)</option>'+
      '<option value="certo-errado"'+(f.formato==='certo-errado'?' selected':'')+'>Certo/errado com penalidade (estilo Cebraspe)</option></select></div>'+
    '<div class="field"><label>Mínimo por bloco/disciplina % (eliminação, 0 = sem)</label>'+
      '<input id="sim-minimo" type="number" min="0" max="100" value="'+(f.minimoBloco||0)+'"></div>'+
    '<div class="field"><label>Nota de corte estimada % (0 = sem)</label>'+
      '<input id="sim-corte" type="number" min="0" max="100" value="'+(f.notaCorte||0)+'"></div></div>'+
    '<div class="actions"><button class="btn gold" data-act="sim-iniciar">Iniciar simulado</button></div>'+
    '<p class="label">Questões sorteadas do banco de treino, sem repetir. No certo/errado, cada item apresenta uma afirmativa para julgar e uma errada anula uma certa (branco não pontua), como na regra clássica do Cebraspe — confira sempre o edital. Correção comentada ao finalizar.</p></div>';
  h+='<div class="panel"><div class="head"><h2>Histórico</h2></div>'+
    (hist.length?hist.map(function(s){
      return '<div class="row"><div class="grow"><b>'+esc(s.data.titulo||'Simulado')+'</b>'+
        '<div class="label">'+fmtDate(s.data.em)+' • '+s.data.acertos+'/'+s.data.total+
        ' ('+s.data.percentual+'%) • '+Math.round((s.data.tempoSeg||0)/60)+' min</div></div>'+
        '<button class="btn small red" data-act="rec-excluir" data-id="'+s.id+'">Excluir</button></div>';
    }).join(''):'<div class="empty">Nenhum simulado feito ainda.</div>')+'</div>';
  return h;
}
function montarItensCE(questoes){
  return questoes.map(function(q,i){
    var gab=Number(q.data.gabarito);
    var correta=(i%2===0);
    var altIdx=correta?gab:(gab+1+(i%4))%5;
    return {questao:q,altIdx:altIdx,afirmacaoCorreta:correta,
      afirmativa:(q.data.alternativas||[])[altIdx]||''};
  });
}
function startSim(poolOverride,tituloOverride,opts){
  opts=opts||{};
  var f=filters.sim||(filters.sim={disciplina:'',dificuldade:'',qtd:20,minutos:60,formato:'multipla',minimoBloco:0,notaCorte:0});
  var questoes,minutos;
  if(poolOverride){
    questoes=poolOverride;minutos=opts.minutos||Math.max(10,questoes.length*3);
  }else{
    f.disciplina=$('#sim-disciplina').value;f.dificuldade=$('#sim-dificuldade').value;
    f.qtd=Math.max(1,Math.min(300,Number($('#sim-qtd').value)||20));
    f.minutos=Math.max(1,Number($('#sim-minutos').value)||60);
    f.formato=$('#sim-formato')?$('#sim-formato').value:'multipla';
    f.minimoBloco=Math.max(0,Math.min(100,Number(($('#sim-minimo')||{}).value)||0));
    f.notaCorte=Math.max(0,Math.min(100,Number(($('#sim-corte')||{}).value)||0));
    var pool=byKind('questao').filter(function(q){
      return (!f.disciplina||q.data.disciplina===f.disciplina)&&
             (!f.dificuldade||q.data.dificuldade===f.dificuldade);
    });
    if(!pool.length){toast('Nenhuma questão com esses filtros.');return;}
    questoes=shuffle(pool).slice(0,f.qtd);minutos=f.minutos;
  }
  sim={questoes:questoes,choices:{},atual:0,restante:minutos*60,totalSeg:minutos*60,
       paused:false,finished:false,iniciadoEm:Date.now(),
       formato:opts.formato||f.formato||'multipla',
       minimoBloco:opts.minimoBloco!=null?opts.minimoBloco:(f.minimoBloco||0),
       notaCorte:opts.notaCorte!=null?opts.notaCorte:(f.notaCorte||0),
       diagnostico:!!opts.diagnostico,
       titulo:tituloOverride||('Simulado '+(f.disciplina||'misto')+' • '+questoes.length+' questões'+
         ((opts.formato||f.formato)==='certo-errado'?' • certo/errado (Cebraspe)':''))};
  if(sim.formato==='certo-errado')sim.itensCE=montarItensCE(questoes);
  page=opts.diagnostico?'diagnostico':'simulados';
  render();
}
function fmtTimer(seg){
  seg=Math.max(0,seg);
  var h=Math.floor(seg/3600),m=Math.floor(seg%3600/60),s=seg%60;
  return (h?h+':':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}
function startSimTimer(){
  clearInterval(sim._timer);
  sim._timer=setInterval(function(){
    if(!sim||sim.finished||sim.paused)return;
    sim.restante--;
    var el=$('#sim-timer');if(el)el.textContent=fmtTimer(sim.restante);
    if(sim.restante<=0){toast('Tempo esgotado — simulado finalizado.');finishSim();}
  },1000);
}
function vSimRun(){
  var q=sim.questoes[sim.atual];
  var respondidas=Object.keys(sim.choices).length;
  var h='<div class="panel"><div class="head"><h2>'+esc(sim.titulo)+'</h2>'+
    '<span class="timer" id="sim-timer">'+fmtTimer(sim.restante)+'</span></div>'+
    '<div class="label">Questão '+(sim.atual+1)+' de '+sim.questoes.length+' • '+respondidas+' respondida(s)'+
    (sim.paused?' • <b>pausado</b>':'')+'</div>'+
    '<div class="bar"><i style="width:'+Math.round(respondidas/sim.questoes.length*100)+'%"></i></div>'+
    '<div class="cartao">'+sim.questoes.map(function(qq,i){
      return '<button data-act="sim-ir" data-i="'+i+'" class="'+
        (sim.choices[i]!=null?'respondida ':'')+(i===sim.atual?'atual':'')+'">'+(i+1)+'</button>';
    }).join('')+'</div></div>';
  if(sim.formato==='certo-errado'&&sim.itensCE){
    var item=sim.itensCE[sim.atual];
    h+='<div class="panel" style="margin:10px 0"><span class="tag gold">'+esc(q.data.disciplina)+'</span>'+
      '<span class="tag">'+esc(q.data.assunto||'')+'</span><span class="tag">Certo ou errado</span>'+
      '<p style="font-weight:650;margin:10px 0">'+esc(q.data.enunciado)+'</p>'+
      '<div class="comentario"><b>Julgue a afirmativa:</b><br>'+esc(item.afirmativa)+'</div>'+
      '<div class="toolbar" style="justify-content:center;margin-top:12px">'+
      '<button class="btn '+(sim.choices[sim.atual]==='C'?'gold':'light')+'" data-act="sim-responder-ce" data-i="C">Certo</button>'+
      '<button class="btn '+(sim.choices[sim.atual]==='E'?'gold':'light')+'" data-act="sim-responder-ce" data-i="E">Errado</button>'+
      '<button class="btn light" data-act="sim-branco">Deixar em branco</button></div>'+
      '<p class="label" style="text-align:center">Uma errada anula uma certa; em branco não pontua nem penaliza.</p></div>';
  }else{
    h+=questaoCard(q,{act:'sim-responder',escolha:sim.choices[sim.atual],revelar:false});
  }
  h+='<div class="toolbar" style="justify-content:space-between">'+
    '<button class="btn light" data-act="sim-anterior" '+(sim.atual===0?'disabled':'')+'>← Anterior</button>'+
    '<button class="btn light" data-act="sim-pausa">'+(sim.paused?'Retomar':'Pausar')+'</button>'+
    (sim.atual<sim.questoes.length-1
      ?'<button class="btn" data-act="sim-proxima">Próxima →</button>'
      :'<button class="btn gold" data-act="sim-finalizar">Finalizar e corrigir</button>')+'</div>'+
    '<div class="toolbar"><button class="btn red" data-act="sim-cancelar">Cancelar simulado</button>'+
    (sim.atual<sim.questoes.length-1?'<button class="btn gold" data-act="sim-finalizar">Finalizar e corrigir</button>':'')+'</div>';
  return h;
}
function finishSim(){
  if(!sim||sim.finished)return;
  clearInterval(sim._timer);
  var tempoSeg=sim.totalSeg-Math.max(0,sim.restante);
  var grade,choices;
  if(sim.formato==='certo-errado'&&sim.itensCE){
    choices=sim.questoes.map(function(q,i){return sim.choices[i]!=null?sim.choices[i]:null;});
    grade=gradeCertoErrado(sim.itensCE,choices);
    grade.detalhe=grade.detalhe.map(function(d,i){
      return {questaoId:sim.questoes[i].id,escolha:d.escolha,correta:d.correta,status:d.status,gabarito:d.gabarito};
    });
  }else{
    choices=sim.questoes.map(function(q,i){return sim.choices[i]!=null?sim.choices[i]:null;});
    grade=gradeAnswers(sim.questoes,choices);
  }
  /* blocos por disciplina */
  var blocos={};
  sim.questoes.forEach(function(q,i){
    var d=q.data.disciplina||'Outras';
    blocos[d]=blocos[d]||{total:0,acertos:0,erros:0};
    blocos[d].total++;
    if(grade.detalhe[i].correta)blocos[d].acertos++;
    else if(choices[i]!=null)blocos[d].erros++;
  });
  Object.keys(blocos).forEach(function(d){
    var b=blocos[d];
    b.percentual=Math.round(b.acertos/b.total*100);
    b.liquidoPct=Math.round((b.acertos-b.erros)/b.total*100);
  });
  sim.finished=true;sim.grade=grade;sim.tempoSeg=tempoSeg;sim.blocos=blocos;
  grade.detalhe.forEach(function(d,i){
    if(choices[i]!==null&&choices[i]!==undefined){
      var escolha=d.escolha;
      if(sim.formato==='certo-errado')escolha=(d.escolha==='C')?sim.itensCE[i].altIdx:-1;
      var anterior=state.answers[d.questaoId]||{};
      state.answers[d.questaoId]={escolha:escolha,correta:d.correta,em:Date.now(),
        origem:sim.diagnostico?'diagnostico':'simulado',motivo:anterior.motivo||''};
    }
  });
  if(sim.diagnostico){
    var porDisc={};
    Object.keys(blocos).forEach(function(d){
      porDisc[d]={total:blocos[d].total,acertos:blocos[d].acertos,
        percentual:blocos[d].percentual,nivel:diagnosticLevel(blocos[d].percentual,blocos[d].total)};
    });
    upsertRec('diagnostico',{em:Date.now(),total:grade.total,acertos:grade.acertos,
      percentual:grade.percentual,porDisciplina:porDisc,tempoSeg:tempoSeg});
  }else{
    upsertRec('simulado',{titulo:sim.titulo,em:Date.now(),total:grade.total,acertos:grade.acertos,
      percentual:grade.percentual,tempoSeg:tempoSeg,formato:sim.formato,
      notaBruta:grade.notaBruta!=null?grade.notaBruta:grade.acertos,
      notaLiquida:grade.notaLiquida!=null?grade.notaLiquida:grade.acertos,
      erros:grade.erros||0,blocos:blocos,
      questoes:sim.questoes.map(function(q){return q.id;}),respostas:choices});
  }
  saveState();render();
}
function vSimResult(){
  var g=sim.grade;
  var ce=sim.formato==='certo-errado';
  var h='<div class="hero"><div class="label">Resultado do '+(sim.diagnostico?'diagnóstico':'simulado')+'</div>'+
    '<div class="value">'+g.acertos+' / '+g.total+' • '+g.percentual+'%'+(ce?' líquido':'')+'</div>'+
    '<div class="sub">'+(ce?'Nota bruta '+g.notaBruta+' • nota líquida '+g.notaLiquida+' ('+g.erros+' erro(s) anulando acertos) • ':'')+
    'Tempo usado: '+fmtTimer(sim.tempoSeg)+' • respostas salvas no seu desempenho e no caderno de erros</div></div>';
  if(sim.blocos){
    var eliminados=[];
    h+='<div class="panel"><div class="head"><h2>Blocos por disciplina</h2></div>'+
      Object.keys(sim.blocos).sort().map(function(d){
        var b=sim.blocos[d],pct=ce?b.liquidoPct:b.percentual;
        var abaixo=sim.minimoBloco>0&&pct<sim.minimoBloco;
        if(abaixo)eliminados.push(d);
        return '<div class="kv"><span>'+esc(d)+(abaixo?' <b class="negative">(abaixo do mínimo de '+sim.minimoBloco+'%)</b>':'')+'</span>'+
          '<b>'+b.acertos+'/'+b.total+' ('+pct+'%)</b></div>'+
          '<div class="bar"><i style="width:'+Math.max(0,Math.min(100,pct))+'%" class="'+(abaixo?'over':pct<70?'warn':'')+'"></i></div>';
      }).join('')+
      (sim.minimoBloco>0?'<p class="small-txt">'+(eliminados.length
        ?'<b class="negative">Eliminação estimada</b> pelo mínimo de bloco em: '+esc(eliminados.join(', '))+'.'
        :'<b class="positive">Nenhum bloco abaixo do mínimo</b> de '+sim.minimoBloco+'%.')+'</p>':'')+
      (sim.notaCorte>0?'<p class="small-txt">Nota de corte estimada informada: '+sim.notaCorte+'% — você fez '+g.percentual+'% ('+
        (g.percentual>=sim.notaCorte?'<b class="positive">acima</b>':'<b class="negative">abaixo</b>')+
        '). Estimativa sua, confira o edital e resultados oficiais.</p>':'')+'</div>';
  }
    '<div class="toolbar"><button class="btn gold" data-act="sim-novo">Novo simulado</button>'+
    '<button class="btn light" data-nav="erros">Ver caderno de erros</button>'+
    '<button class="btn light" data-nav="desempenho">Desempenho</button></div>';
  h+=sim.questoes.map(function(q,i){
    var d=g.detalhe[i];
    var card=questaoCard(q,{mostrarGabarito:true});
    if(d.escolha===null)
      card+='<div class="comentario"><b>Em branco. Gabarito: '+
        LETRAS[Number(q.data.gabarito)]+'.</b><br>'+esc(q.data.comentario||'')+'</div>';
    return '<p class="label" style="margin:14px 0 0">Questão '+(i+1)+' — '+(d.correta?'✓ acerto':d.escolha===null||d.escolha===undefined?'○ em branco':'✕ erro')+(ce?' • afirmativa '+(sim.itensCE[i].afirmacaoCorreta?'correta (Certo)':'errada (Errado)'):'')+'</p>'+card;
  }).join('');
  return h;
}


/* ---------- diagnóstico ---------- */
function vDiagnostico(){
  if(sim&&sim.diagnostico)return sim.finished?vSimResult():vSimRun();
  var diags=byKind('diagnostico').slice().reverse();
  var h='<div class="panel"><div class="head"><h2>Diagnóstico inicial</h2></div>'+
    '<p class="small-txt muted">Um teste rápido com questões de todas as disciplinas para medir seu nível '+
    'de partida (iniciante, intermediário ou avançado) e orientar o plano automático. '+
    'As respostas entram no seu desempenho real.</p>'+
    '<div class="toolbar"><button class="btn gold" data-act="diag-iniciar">Iniciar diagnóstico</button>'+
    '<button class="btn light" data-nav="plano">Ir para o plano automático</button></div></div>';
  if(diags.length){
    var d=diags[0].data;
    h+='<div class="panel"><div class="head"><h2>Último diagnóstico — '+fmtDate(d.em)+'</h2></div>'+
      '<div class="value">'+d.acertos+' / '+d.total+' • '+d.percentual+'%</div>'+
      Object.keys(d.porDisciplina||{}).sort().map(function(k){
        var v=d.porDisciplina[k];
        return '<div class="kv"><span>'+esc(k)+'</span><b>'+v.acertos+'/'+v.total+' ('+v.percentual+'%) • '+esc(v.nivel)+'</b></div>'+
          '<div class="bar"><i style="width:'+v.percentual+'%" class="'+(v.percentual<50?'over':v.percentual<75?'warn':'')+'"></i></div>';
      }).join('')+'</div>';
    if(diags.length>1)
      h+='<div class="panel"><div class="head"><h2>Histórico</h2></div>'+diags.slice(1).map(function(x){
        return '<div class="row"><div class="grow">'+fmtDate(x.data.em)+'</div><b>'+
          x.data.acertos+'/'+x.data.total+' ('+x.data.percentual+'%)</b></div>';}).join('')+'</div>';
  }
  return h;
}

/* ---------- discursiva / redação ---------- */
var TEMAS_DISCURSIVA=[
 {tema:'Inteligência artificial e o futuro do serviço público',area:'Administração/Geral',banca:'FGV/Cebraspe'},
 {tema:'Transparência e controle social na Administração Pública',area:'Administração',banca:'FCC/FGV'},
 {tema:'Segurança pública e direitos fundamentais',area:'Policial/Jurídica',banca:'Cebraspe/Vunesp'},
 {tema:'Reforma tributária e justiça fiscal no Brasil',area:'Fiscal',banca:'FGV/FCC'},
 {tema:'Educação inclusiva e tecnologia em sala de aula',area:'Educação',banca:'Quadrix/IBFC'},
 {tema:'Saúde mental e políticas públicas de prevenção',area:'Saúde',banca:'IBFC/Quadrix'},
 {tema:'Meio ambiente, mudanças climáticas e desenvolvimento sustentável',area:'Ambiental/Geral',banca:'Cebraspe/FGV'},
 {tema:'Proteção de dados pessoais e cidadania digital (LGPD)',area:'Tecnologia/Jurídica',banca:'FGV/Cebraspe'},
 {tema:'Desigualdade social e acesso à Justiça',area:'Jurídica/Tribunais',banca:'FCC/Vunesp'},
 {tema:'Gestão por resultados e eficiência no setor público',area:'Administração',banca:'FGV/Quadrix'},
 {tema:'Sistema bancário, inclusão financeira e Pix',area:'Bancária',banca:'Cesgranrio'},
 {tema:'Ética, probidade e combate à corrupção',area:'Controle/Administração',banca:'Cebraspe/FCC'}
];
var CRITERIOS_RUBRICA=['Conteúdo e argumentação','Estrutura (introdução, desenvolvimento, conclusão)','Coesão e coerência','Gramática e norma culta','Proposta / fechamento'];
var disc={tema:'',inicio:0,texto:''};
function vDiscursiva(){
  var f=filters.disc||(filters.disc={tema:TEMAS_DISCURSIVA[0].tema});
  var hist=byKind('redacao').slice().reverse();
  var h='<div class="panel"><div class="head"><h2>Discursiva e redação</h2>'+
    '<span class="timer" id="disc-timer">00:00</span></div>'+
    '<div class="field"><label>Tema</label><select id="disc-tema">'+
    TEMAS_DISCURSIVA.map(function(t){
      return '<option value="'+esc(t.tema)+'"'+(t.tema===f.tema?' selected':'')+'>'+esc(t.tema)+' ('+esc(t.area)+' • '+esc(t.banca)+')</option>';
    }).join('')+'</select></div>'+
    '<div class="field"><label>Ou tema livre</label><input id="disc-tema-livre" placeholder="Digite seu tema (opcional)"></div>'+
    '<div class="toolbar"><button class="btn light" data-act="disc-iniciar">Iniciar cronômetro</button>'+
    '<span class="label">Estrutura sugerida: introdução com tese • 2–3 parágrafos de desenvolvimento com argumentos e exemplos • conclusão com proposta/fechamento.</span></div>'+
    '<div class="field"><label>Seu texto</label><textarea id="disc-texto" rows="12" placeholder="Escreva aqui…">'+esc(disc.texto||'')+'</textarea>'+
    '<span class="label" id="disc-contagem"></span></div>'+
    '<h3>Rubrica de autoavaliação (0 a 5 por critério)</h3>'+
    CRITERIOS_RUBRICA.map(function(c,i){
      return '<div class="field"><label>'+esc(c)+'</label><select id="rub-'+i+'">'+
        [0,1,2,3,4,5].map(function(n){return '<option value="'+n+'"'+(n===3?' selected':'')+'>'+n+'</option>';}).join('')+
        '</select></div>';
    }).join('')+
    '<div class="actions"><button class="btn gold" data-act="disc-salvar">Salvar redação e nota da rubrica</button></div></div>';
  h+='<div class="panel"><div class="head"><h2>Histórico de redações</h2></div>'+
    (hist.length?hist.map(function(r){
      var d=r.data;
      return '<details style="margin:8px 0"><summary><b>'+esc(d.tema)+'</b> — '+fmtDate(d.em)+
        ' • rubrica '+d.totalRubrica+'/25'+(d.tempoSeg?' • '+fmtTimer(d.tempoSeg):'')+'</summary>'+
        '<p class="small-txt" style="white-space:pre-wrap">'+esc(d.texto)+'</p>'+
        '<div class="label">'+CRITERIOS_RUBRICA.map(function(c,i){return esc(c)+': '+((d.rubrica||[])[i]||0);}).join(' • ')+'</div>'+
        '<button class="btn small red" data-act="rec-excluir" data-id="'+r.id+'">Excluir</button></details>';
    }).join(''):'<div class="empty">Nenhuma redação salva ainda.</div>')+'</div>';
  return h;
}

/* ---------- lei seca ---------- */
function vLeiSeca(){
  var f=filters.leiseca||(filters.leiseca={q:'',disciplina:'',fav:''});
  var todas=byKind('material').filter(function(m){return m.data.origem==='lei-seca';});
  var list=todas.filter(function(m){
    var d=m.data;
    return (!f.disciplina||d.disciplina===f.disciplina)&&(!f.fav||d.favorita)&&
      (!f.q||(d.titulo+' '+d.assunto+' '+d.disciplina).toLowerCase().indexOf(f.q.toLowerCase())>=0);
  });
  var h='<div class="notice"><b>'+todas.length+' referências oficiais de lei seca</b> (Planalto e fontes oficiais), '+
    'com roteiro de estudo, favoritos e suas marcações. O texto integral abre no navegador.</div>'+
    '<div class="toolbar"><input id="f-q" placeholder="Buscar lei ou assunto…" value="'+esc(f.q)+'">'+
    '<select id="f-disciplina">'+optionsHtml(uniq(todas.map(function(m){return m.data.disciplina;})),f.disciplina,'Todas as disciplinas')+'</select>'+
    '<select id="f-fav"><option value="">Todas</option><option value="1"'+(f.fav?' selected':'')+'>Só favoritas</option></select></div>';
  h+=list.map(function(m){
    var d=m.data;
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(d.titulo)+'</h3>'+
      '<button class="btn small '+(d.favorita?'gold':'light')+'" data-act="lei-fav" data-id="'+m.id+'">'+(d.favorita?'★ Favorita':'☆ Favoritar')+'</button></div>'+
      '<span class="tag gold">'+esc(d.disciplina||'')+'</span><span class="tag">'+esc(d.assunto||'')+'</span>'+
      '<span class="tag">'+esc(d.tipo||'Lei / norma')+'</span>'+
      '<div class="label" style="margin-top:6px">Fonte: '+esc(d.fonte||'')+'</div>'+
      (d.resumo?'<p class="small-txt">'+esc(d.resumo)+'</p>':'')+
      '<div class="field"><label>Minhas marcações / anotações</label>'+
      '<textarea id="lei-nota-'+m.id+'" rows="2" placeholder="Artigos importantes, prazos, pegadinhas…">'+esc(d.anotacoes||d.marcacoes||'')+'</textarea></div>'+
      '<div class="toolbar">'+(d.link?'<button class="btn small" data-act="abrir" data-url="'+esc(d.link)+'">Abrir texto oficial</button>':'')+
      '<button class="btn small light" data-act="lei-salvar-nota" data-id="'+m.id+'">Salvar marcações</button></div></div>';
  }).join('')||'<div class="empty">Nenhuma referência com esses filtros.</div>';
  return h;
}

/* ---------- plano, pomodoro, calendário ---------- */
function paintPomodoro(){
  var el=$('#pomo-tempo');if(el)el.textContent=fmtTimer(pomodoro.seconds);
  var m=$('#pomo-modo');if(m)m.textContent=pomodoro.mode==='foco'?'Foco':'Pausa';
  var b=$('#pomo-btn');if(b)b.textContent=pomodoro.running?'Pausar':'Iniciar';
}
function pomoTick(){
  if(!pomodoro.running)return;
  pomodoro.seconds--;
  if(pomodoro.seconds<=0){
    pomodoro.mode=pomodoro.mode==='foco'?'pausa':'foco';
    pomodoro.seconds=(pomodoro.mode==='foco'?25:5)*60;
    toast(pomodoro.mode==='pausa'?'Foco concluído! Pausa de 5 minutos.':'Pausa encerrada. Hora de focar!');
    if(navigator.vibrate)navigator.vibrate(200);
  }
  paintPomodoro();
}
function vPlano(){
  var tarefas=byKind('tarefa').slice().sort(function(a,b){
    return String(a.data.data||'9999').localeCompare(String(b.data.data||'9999'));
  });
  var hoje=todayKey();
  var concursos=byKind('concurso').filter(function(c){return c.data.dataProva;});
  var atrasadas=tarefas.filter(function(t){return !t.data.feita&&t.data.data&&t.data.data<hoje;}).length;
  var h='<div class="panel"><div class="head"><h2>Plano automático até a prova</h2></div>'+
    '<p class="small-txt muted">Gera tarefas diárias até a data da prova, priorizando suas disciplinas mais fracas '+
    '(pelo desempenho/diagnóstico). Você pode editar ou excluir qualquer tarefa depois.</p>'+
    '<div class="formgrid"><div class="field"><label>Concurso-alvo</label><select id="plano-concurso">'+
    '<option value="">— escolher —</option>'+
    concursos.map(function(c){
      return '<option value="'+c.id+'"'+(state.perfil.concursoAlvo===c.id?' selected':'')+'>'+
        esc(c.data.orgao)+' — prova '+fmtDataBR(c.data.dataProva)+'</option>';}).join('')+'</select></div>'+
    '<div class="field"><label>Ou data da prova</label><input id="plano-data" type="date"></div>'+
    '<div class="field"><label>Horas de estudo por dia</label>'+
    '<input id="plano-horas" type="number" min="1" max="12" value="'+(state.perfil.horasDia||2)+'"></div></div>'+
    '<div class="toolbar"><button class="btn gold" data-act="plano-gerar">Gerar plano automático</button>'+
    (atrasadas?'<button class="btn light" data-act="plano-redistribuir">Redistribuir '+atrasadas+' tarefa(s) atrasada(s)</button>':'')+
    '</div></div>';
  h+='<div class="grid2"><div class="panel"><div class="head"><h2>Pomodoro</h2>'+
    '<span class="tag gold" id="pomo-modo">Foco</span></div>'+
    '<div class="timer" id="pomo-tempo" style="font-size:44px;text-align:center">'+fmtTimer(pomodoro.seconds)+'</div>'+
    '<div class="toolbar" style="justify-content:center">'+
    '<button class="btn gold" id="pomo-btn" data-act="pomo-toggle">'+(pomodoro.running?'Pausar':'Iniciar')+'</button>'+
    '<button class="btn light" data-act="pomo-reset">Reiniciar</button></div>'+
    '<p class="label" style="text-align:center">25 min de foco • 5 min de pausa</p></div>';
  h+='<div class="panel"><div class="head"><h2>Meta diária</h2></div>'+
    '<div class="field"><label>Questões por dia</label>'+
    '<input id="meta-diaria" type="number" min="1" max="500" value="'+(state.perfil.metaDiaria||20)+'"></div>'+
    '<div class="actions"><button class="btn" data-act="meta-salvar">Salvar meta</button></div></div></div>';
  h+='<div class="panel"><div class="head"><h2>Tarefas de estudo</h2>'+
    '<button class="btn small gold" data-act="tarefa-nova">+ Tarefa</button></div>'+
    (tarefas.length?tarefas.map(function(t){
      var d=t.data;
      return '<label class="check"><input type="checkbox" data-act-change="tarefa-feita" data-id="'+t.id+'"'+(d.feita?' checked':'')+'>'+
        '<span class="grow '+(d.feita?'done':'')+'" style="flex:1"><b>'+esc(d.titulo)+'</b>'+
        '<div class="label">'+esc(d.disciplina||'')+(d.data?' • '+esc(d.data.split('-').reverse().join('/')):'')+
        (d.data&&d.data<hoje&&!d.feita?' • <b style="color:var(--red)">atrasada</b>':'')+'</div></span>'+
        '<button class="btn small red" data-act="rec-excluir" data-id="'+t.id+'">Excluir</button></label>';
    }).join(''):'<div class="empty">Nenhuma tarefa. Monte seu plano da semana.</div>')+'</div>';
  /* calendário do mês atual */
  var now=new Date(),ano=now.getFullYear(),mes=now.getMonth();
  var primeiro=new Date(ano,mes,1),diasNoMes=new Date(ano,mes+1,0).getDate();
  var porDia={};tarefas.forEach(function(t){
    if(t.data.data){(porDia[t.data.data]=porDia[t.data.data]||[]).push(t.data.titulo);}
  });
  h+='<div class="panel"><div class="head"><h2>Calendário — '+
    now.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})+'</h2></div><div class="cal">'+
    ['D','S','T','Q','Q','S','S'].map(function(d){return '<div class="dow">'+d+'</div>';}).join('')+
    Array.from({length:primeiro.getDay()},function(){return '<div></div>';}).join('')+
    Array.from({length:diasNoMes},function(_,i){
      var dia=i+1,key=ano+'-'+String(mes+1).padStart(2,'0')+'-'+String(dia).padStart(2,'0');
      return '<div class="day'+(key===hoje?' today':'')+'"><span class="n">'+dia+'</span>'+
        (porDia[key]||[]).slice(0,2).map(function(t){return '<span class="dot">• '+esc(t)+'</span>';}).join('')+'</div>';
    }).join('')+'</div></div>';
  return h;
}

/* ---------- flashcards ---------- */
var flashAtual=null,flashVirado=false;
function vFlashcards(){
  var cards=byKind('flashcard');
  var devidos=cards.filter(function(c){return (c.data.proximaRevisao||0)<=Date.now();});
  var h='<div class="toolbar"><button class="btn gold" data-act="flash-novo">+ Flashcard</button></div>'+
    '<p class="muted small-txt">'+cards.length+' cartão(ões) • '+devidos.length+' para revisar agora. '+
    'A revisão espaçada agenda o próximo retorno conforme você acerta.</p>';
  if(devidos.length){
    if(!flashAtual||!devidos.find(function(c){return c.id===flashAtual;})){
      flashAtual=devidos[0].id;flashVirado=false;
    }
    var c=findRec(flashAtual);
    h+='<div class="panel flash" data-act="flash-virar"><div>'+
      (flashVirado?'<div class="verso">'+esc(c.data.verso)+'</div>'
                  :'<div class="frente">'+esc(c.data.frente)+'</div><div class="label">toque para ver a resposta</div>')+
      '</div></div>';
    if(flashVirado)
      h+='<div class="toolbar" style="justify-content:center">'+
        '<button class="btn red" data-act="flash-nota" data-nota="0" data-id="'+c.id+'">Esqueci</button>'+
        '<button class="btn light" data-act="flash-nota" data-nota="1" data-id="'+c.id+'">Difícil</button>'+
        '<button class="btn" data-act="flash-nota" data-nota="2" data-id="'+c.id+'">Bom</button>'+
        '<button class="btn gold" data-act="flash-nota" data-nota="3" data-id="'+c.id+'">Fácil</button></div>'+
        '<p class="label" style="text-align:center">Revisão espaçada: esqueci volta hoje; difícil em 1 dia; bom/fácil avançam nos intervalos 1–3–7–15–30–60 dias.</p>';
  }else{
    h+='<div class="empty">Nada para revisar agora. Volte quando os cartões vencerem.</div>';
  }
  h+='<div class="panel"><div class="head"><h2>Todos os cartões</h2></div>'+
    cards.map(function(c){
      return '<div class="row"><div class="grow"><b>'+esc(c.data.frente)+'</b>'+
        '<div class="label">'+esc(c.data.disciplina||'Geral')+' • nível '+(c.data.nivel||0)+
        ' • próxima revisão: '+((c.data.proximaRevisao||0)<=Date.now()?'agora':fmtDate(c.data.proximaRevisao))+'</div></div>'+
        '<button class="btn small light" data-act="flash-editar" data-id="'+c.id+'">Editar</button>'+
        '<button class="btn small red" data-act="rec-excluir" data-id="'+c.id+'">Excluir</button></div>';
    }).join('')+'</div>';
  return h;
}

/* ---------- desempenho / biblioteca / busca ---------- */
function vDesempenho(){
  var st=computeStats(state.records,state.answers);
  if(!st.total)
    return '<div class="empty">Sem respostas ainda. Seu desempenho aparece aqui, '+
      'calculado só das suas respostas reais — nada fictício.</div>'+
      '<div class="toolbar" style="justify-content:center"><button class="btn gold" data-nav="questoes">Responder questões</button></div>';
  var barras=barrasHtml;
  var fracas=Object.keys(st.porDisciplina)
    .map(function(d){var v=st.porDisciplina[d];return {d:d,pct:v.acertos/v.total,total:v.total};})
    .filter(function(x){return x.total>=3;}).sort(function(a,b){return a.pct-b.pct;});
  var h='<div class="cards">'+statCard('Respondidas',st.total)+
    statCard('Acertos',st.acertos)+statCard('Aproveitamento',st.percentual+'%')+
    statCard('Sequência',st.sequencia+' dia(s)')+'</div>';
  if(fracas.length)
    h+='<div class="notice">Ponto de atenção: <b>'+esc(fracas[0].d)+'</b> está com '+
      Math.round(fracas[0].pct*100)+'% de acertos. Priorize essa disciplina no plano.</div>';
  var prev=forecast(st,70);
  if(prev)
    h+='<div class="panel"><div class="head"><h2>Previsão de desempenho (estimativa)</h2></div>'+
      '<div class="kv"><span>Aproveitamento atual</span><b>'+prev.atual+'%</b></div>'+
      '<div class="kv"><span>Meta de referência</span><b>'+prev.meta+'%</b></div>'+
      '<div class="kv"><span>Acertos seguidos para alcançar a meta</span><b>'+prev.questoesParaMeta+'</b></div>'+
      '<p class="label">'+esc(prev.rotulo)+'</p>'+
      '<div class="toolbar"><button class="btn" data-act="relatorio-exportar">Exportar relatório (HTML p/ imprimir/PDF)</button>'+
      '<button class="btn light" data-act="relatorio-imprimir">Imprimir / salvar PDF</button></div></div>';
  h+='<div class="grid2"><div class="panel"><div class="head"><h2>Por disciplina</h2></div>'+
    barras(st.porDisciplina)+'</div>'+
    '<div class="panel"><div class="head"><h2>Por dificuldade</h2></div>'+
    barras(st.porDificuldade)+'</div></div>';
  var sims=byKind('simulado').slice().reverse();
  h+='<div class="panel"><div class="head"><h2>Simulados</h2></div>'+
    (sims.length?sims.map(function(s){
      return '<div class="row"><div class="grow"><b>'+esc(s.data.titulo||'Simulado')+'</b>'+
        '<div class="label">'+fmtDate(s.data.em)+'</div></div><b>'+s.data.acertos+'/'+s.data.total+
        ' ('+s.data.percentual+'%)</b></div>';
    }).join(''):'<div class="empty">Nenhum simulado ainda.</div>')+'</div>';
  return h;
}
function vBiblioteca(){
  var f=filters.bib||(filters.bib={q:''});
  var list=byKind('material').filter(function(m){
    return !f.q||(m.data.titulo+' '+(m.data.disciplina||'')).toLowerCase().indexOf(f.q.toLowerCase())>=0;
  }).reverse();
  var h='<div class="toolbar"><input id="f-q" placeholder="Buscar material…" value="'+esc(f.q)+'">'+
    '<button class="btn gold" data-act="material-novo">+ Material</button></div>'+
    '<p class="muted small-txt">Apostilas, leis, resumos e links que você cadastrar.</p>';
  h+=list.map(function(m){
    var d=m.data;
    return '<div class="panel" style="margin:10px 0"><div class="head"><h3>'+esc(d.titulo)+'</h3>'+
      '<span><button class="btn small light" data-act="material-editar" data-id="'+m.id+'">Editar</button> '+
      '<button class="btn small red" data-act="rec-excluir" data-id="'+m.id+'">Excluir</button></span></div>'+
      (d.disciplina?'<span class="tag gold">'+esc(d.disciplina)+'</span>':'')+
      (d.assunto?'<span class="tag">'+esc(d.assunto)+'</span>':'')+
      (d.resumo?'<p class="small-txt">'+esc(d.resumo)+'</p>':'')+(d.notas?'<p class="small-txt">'+esc(d.notas)+'</p>':'')+
      (d.link?'<div class="toolbar"><button class="btn small" data-act="abrir" data-url="'+esc(d.link)+'">Abrir material</button></div>':'')+
      '</div>';
  }).join('')||'<div class="empty">Biblioteca vazia.</div>';
  return h;
}
function vBusca(){
  var f=filters.busca||(filters.busca={q:''});
  var h='<div class="toolbar"><input id="f-q" placeholder="Buscar em bancas, cargos, provas, questões…" value="'+esc(f.q)+'"></div>';
  if(!f.q||f.q.length<2)return h+'<p class="muted small-txt">Digite pelo menos 2 letras.</p>';
  var q=f.q.toLowerCase(),out=[];
  state.records.forEach(function(r){
    var d=r.data,texto='';
    if(r.kind==='banca')texto=d.sigla+' '+d.nome;
    else if(r.kind==='cargo')texto=d.cargo+' '+d.area;
    else if(r.kind==='prova')texto=d.titulo+' '+d.orgao+' '+d.cargo;
    else if(r.kind==='gabarito')texto=d.prova;
    else if(r.kind==='questao')texto=d.enunciado+' '+d.assunto+' '+d.disciplina;
    else if(r.kind==='concurso')texto=(d.orgao||'')+' '+(d.cargo||'');
    else if(r.kind==='material')texto=d.titulo;
    else if(r.kind==='flashcard')texto=d.frente;
    else if(r.kind==='redacao')texto=d.tema;
    else return;
    if(texto.toLowerCase().indexOf(q)>=0)out.push({r:r,texto:texto});
  });
  var destino={banca:'bancas',cargo:'cargos',prova:'provas',gabarito:'gabaritos',
    questao:'questoes',concurso:'concursos',material:'biblioteca',flashcard:'flashcards',redacao:'discursiva'};
  var rotulo={banca:'Banca',cargo:'Cargo',prova:'Prova',gabarito:'Gabarito',questao:'Questão',
    concurso:'Concurso',material:'Material',flashcard:'Flashcard',redacao:'Redação'};
  h+='<p class="muted small-txt">'+out.length+' resultado(s).</p>';
  h+=out.slice(0,60).map(function(x){
    return '<div class="row"><span class="tag gold">'+rotulo[x.r.kind]+'</span>'+
      '<div class="grow">'+esc(x.texto.slice(0,160))+'</div>'+
      '<button class="btn small light" data-nav="'+destino[x.r.kind]+'">Abrir</button></div>';
  }).join('')||'<div class="empty">Nada encontrado.</div>';
  return h;
}

/* ---------- perfil e backup ---------- */
function vPerfil(){
  var p=state.perfil;
  var concursos=byKind('concurso');
  function check(id,label,val){
    return '<label class="check"><input type="checkbox" id="'+id+'"'+(val?' checked':'')+'><span>'+label+'</span></label>';
  }
  return '<div class="panel"><div class="head"><h2>Perfil do estudante</h2>'+
    (p.foto?'<img class="avatar" src="'+p.foto+'" alt="Foto do perfil">':'')+'</div>'+
    '<div class="formgrid">'+
    '<div class="field"><label>Foto do perfil</label><input type="file" id="pf-foto" accept="image/*"></div>'+
    '<div class="field"><label>Nome</label><input id="pf-nome" value="'+esc(p.nome||'')+'"></div>'+
    '<div class="field"><label>Objetivo</label><input id="pf-objetivo" value="'+esc(p.objetivo||'')+'" placeholder="Ex.: carreiras administrativas"></div>'+
    '<div class="field"><label>Escolaridade</label><input id="pf-escolaridade" value="'+esc(p.escolaridade||'')+'"></div>'+
    '<div class="field"><label>Área de interesse</label><input id="pf-area" value="'+esc(p.area||'')+'"></div>'+
    '<div class="field"><label>Concurso-alvo</label><select id="pf-alvo"><option value="">— nenhum —</option>'+
    concursos.map(function(c){
      return '<option value="'+c.id+'"'+(p.concursoAlvo===c.id?' selected':'')+'>'+
        esc(c.data.orgao)+' — '+esc(c.data.cargo||'')+'</option>';}).join('')+'</select></div>'+
    '<div class="field"><label>Nível atual</label><select id="pf-nivel">'+
    ['','Iniciante','Intermediário','Avançado'].map(function(n){
      return '<option value="'+n+'"'+(p.nivel===n?' selected':'')+'>'+(n||'— selecionar —')+'</option>';}).join('')+'</select></div>'+
    '<div class="field"><label>Meta diária (questões)</label><input id="pf-meta" type="number" min="1" max="500" value="'+(p.metaDiaria||20)+'"></div>'+
    '<div class="field"><label>Horas de estudo por dia</label><input id="pf-horas" type="number" min="1" max="12" value="'+(p.horasDia||2)+'"></div>'+
    '<div class="field"><label>Tema</label><select id="pf-tema">'+
      '<option value="light"'+(p.tema!=='dark'?' selected':'')+'>Claro</option>'+
      '<option value="dark"'+(p.tema==='dark'?' selected':'')+'>Escuro</option></select></div>'+
    '<div class="field"><label>Tamanho da fonte</label><select id="pf-fonte">'+
    [[0.9,'Pequena'],[1,'Normal'],[1.15,'Grande'],[1.3,'Muito grande']].map(function(o){
      return '<option value="'+o[0]+'"'+(Number(p.fonteEscala||1)===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+
    '</select></div></div>'+
    check('pf-contraste','Alto contraste',p.altoContraste)+
    check('pf-foco','Modo foco (esconde menus)',p.modoFoco)+
    check('pf-notificacoes','Notificações locais de revisão, meta e prazos',p.notificacoes)+
    check('pf-autobackup','Backup automático local diário (neste aparelho)',p.backupAutomatico!==false)+
    '<p class="label">Notificações são locais, sem internet; a permissão do Android só é pedida ao ativar.</p>'+
    '<div class="actions"><button class="btn gold" data-act="perfil-salvar">Salvar perfil</button></div></div>'+
    '<div class="panel"><div class="head"><h2>Backup JSON</h2></div>'+
    '<p class="small-txt muted">Exporta catálogos, editais, questões, progresso, simulados, diagnóstico, redações, '+
    'tarefas, flashcards, biblioteca/lei seca e perfil no mesmo formato de registros da versão do Muse '+
    '(ponte entre as versões, sem sincronização em nuvem).</p>'+
    '<div class="toolbar"><button class="btn" data-act="backup-exportar">Exportar backup</button>'+
    '<button class="btn light" data-act="backup-compartilhar">Compartilhar</button></div>'+
    '<div class="field"><label>Importar backup</label>'+
    '<select id="backup-modo"><option value="merge">Mesclar com os dados atuais</option>'+
    '<option value="replace">Substituir tudo</option></select></div>'+
    '<input type="file" id="backup-file" accept=".json,application/json" style="display:none">'+
    '<div class="toolbar"><button class="btn" data-act="backup-importar">Escolher arquivo e importar</button></div></div>'+
    '<div class="panel"><div class="head"><h2>Dados neste aparelho</h2></div>'+
    '<div class="kv"><span>Bancas</span><b>'+byKind('banca').length+'</b></div>'+
    '<div class="kv"><span>Editais/concursos</span><b>'+byKind('concurso').length+'</b></div>'+
    '<div class="kv"><span>Questões de treino</span><b>'+byKind('questao').length+'</b></div>'+
    '<div class="kv"><span>Provas oficiais com gabarito</span><b>'+byKind('prova').length+'</b></div>'+
    '<div class="kv"><span>Lei seca (referências oficiais)</span><b>'+byKind('material').filter(function(m){return m.data.origem==='lei-seca';}).length+'</b></div>'+
    '<div class="kv"><span>Respostas registradas</span><b>'+Object.keys(state.answers).length+'</b></div>'+
    '<div class="toolbar"><button class="btn red" data-act="limpar-progresso">Limpar meu progresso</button>'+
    '<button class="btn light" data-act="restaurar-catalogos">Restaurar catálogos de referência</button></div>'+
    '<p class="label">Versão Android 2.0.0 autônoma: núcleo offline, sem sincronização com o Muse. '+
    'Links oficiais de editais, provas, gabaritos e leis abrem no navegador.</p></div>';
}

/* ---------- formulários (modal) ---------- */
var formCtx=null;
function openForm(titulo,fields,values,onSave){
  formCtx={fields:fields,onSave:onSave};
  $('#modal').innerHTML='<div class="modalbg"><div class="modal"><div class="head"><h2>'+esc(titulo)+'</h2>'+
    '<button class="iconbtn" data-act="modal-fechar">✕</button></div>'+
    fields.map(function(f){
      var v=values&&values[f.name]!=null?values[f.name]:'';
      var input;
      if(f.type==='textarea')input='<textarea id="fm-'+f.name+'" rows="'+(f.rows||3)+'" placeholder="'+esc(f.placeholder||'')+'">'+esc(v)+'</textarea>';
      else if(f.type==='select')input='<select id="fm-'+f.name+'">'+(f.options||[]).map(function(o){
        return '<option value="'+esc(o)+'"'+(String(o)===String(v)?' selected':'')+'>'+esc(o)+'</option>';
      }).join('')+'</select>';
      else input='<input id="fm-'+f.name+'" type="'+(f.type||'text')+'" value="'+esc(v)+'" placeholder="'+esc(f.placeholder||'')+'">';
      return '<div class="field"><label>'+esc(f.label)+(f.required?' *':'')+'</label>'+input+
        '<span class="err" id="err-'+f.name+'">Campo obrigatório.</span></div>';
    }).join('')+
    '<div class="actions"><button class="btn light" data-act="modal-fechar">Cancelar</button>'+
    '<button class="btn gold" data-act="modal-salvar">Salvar</button></div></div></div>';
}
function closeModal(){$('#modal').innerHTML='';formCtx=null;}
function saveForm(){
  if(!formCtx)return;
  var data={},ok=true;
  formCtx.fields.forEach(function(f){
    var el=$('#fm-'+f.name),v=el?el.value.trim():'';
    if(f.required&&!v){ok=false;var e=$('#err-'+f.name);if(e)e.style.display='block';}
    data[f.name]=f.type==='number'?(v===''?null:Number(v)):v;
  });
  if(!ok){toast('Preencha os campos obrigatórios.');return;}
  var cb=formCtx.onSave;closeModal();cb(data);
}
var FORMS={
 banca:{titulo:'Banca',fields:[
   {name:'sigla',label:'Sigla',required:true},{name:'nome',label:'Nome completo',required:true},
   {name:'abrangencia',label:'Abrangência'},{name:'formato',label:'Formato das questões'},
   {name:'penalidade',label:'Penalidade por erro'},
   {name:'perfil',label:'Perfil de cobrança',type:'textarea',rows:4},
   {name:'disciplinas',label:'Disciplinas frequentes',type:'textarea',rows:2},
   {name:'site',label:'Site oficial'}]},
 cargo:{titulo:'Cargo',fields:[
   {name:'cargo',label:'Cargo',required:true},{name:'area',label:'Área',required:true},
   {name:'escolaridade',label:'Escolaridade'},
   {name:'disciplinas',label:'Disciplinas-base',type:'textarea',rows:2},
   {name:'observacoes',label:'Observações',type:'textarea',rows:2}]},
 concurso:{titulo:'Concurso / edital',fields:[
   {name:'orgao',label:'Órgão',required:true},{name:'cargo',label:'Cargo'},
   {name:'banca',label:'Banca'},{name:'area',label:'Área'},
   {name:'status',label:'Status',placeholder:'Ex.: inscrições abertas'},
   {name:'vagas',label:'Vagas'},{name:'salario',label:'Salário'},
   {name:'escolaridade',label:'Escolaridade'},{name:'uf',label:'UF'},
   {name:'inscricaoInicio',label:'Inscrições — início',type:'date'},
   {name:'inscricaoFim',label:'Inscrições — fim',type:'date'},
   {name:'dataProva',label:'Data da prova',type:'date'},
   {name:'taxa',label:'Taxa de inscrição'},
   {name:'linkOficial',label:'Link oficial / inscrição'},
   {name:'linkEdital',label:'Link do edital oficial'},
   {name:'topicos',label:'Edital verticalizado (um tópico por linha)',type:'textarea',rows:8}]},
 gabarito:{titulo:'Gabarito',fields:[
   {name:'prova',label:'Prova (órgão — cargo — ano)',required:true},
   {name:'banca',label:'Banca',required:true},
   {name:'tipo',label:'Tipo',type:'select',options:['Preliminar','Oficial','Definitivo']},
   {name:'link',label:'Link oficial do gabarito'},
   {name:'fonte',label:'Fonte'},{name:'anuladas',label:'Questões anuladas'},
   {name:'respostas',label:'Respostas (opcional)',type:'textarea',rows:3},
   {name:'observacoes',label:'Observações / recursos',type:'textarea',rows:2}]},
 tarefa:{titulo:'Tarefa de estudo',fields:[
   {name:'titulo',label:'Tarefa',required:true},{name:'disciplina',label:'Disciplina'},
   {name:'data',label:'Data',type:'date'}]},
 flashcard:{titulo:'Flashcard',fields:[
   {name:'frente',label:'Frente (pergunta)',type:'textarea',rows:3,required:true},
   {name:'verso',label:'Verso (resposta)',type:'textarea',rows:3,required:true},
   {name:'disciplina',label:'Disciplina'}]},
 material:{titulo:'Material da biblioteca',fields:[
   {name:'titulo',label:'Título',required:true},{name:'disciplina',label:'Disciplina'},
   {name:'assunto',label:'Assunto'},{name:'link',label:'Link'},
   {name:'notas',label:'Notas / resumo',type:'textarea',rows:4}]},
 questao:{titulo:'Nova questão de treino',fields:[
   {name:'disciplina',label:'Disciplina',required:true},{name:'assunto',label:'Assunto'},
   {name:'dificuldade',label:'Dificuldade',type:'select',options:['Fácil','Média','Difícil']},
   {name:'enunciado',label:'Enunciado',type:'textarea',rows:3,required:true},
   {name:'altA',label:'Alternativa A',required:true},{name:'altB',label:'Alternativa B',required:true},
   {name:'altC',label:'Alternativa C',required:true},{name:'altD',label:'Alternativa D',required:true},
   {name:'altE',label:'Alternativa E',required:true},
   {name:'gabaritoLetra',label:'Gabarito',type:'select',options:['A','B','C','D','E']},
   {name:'comentario',label:'Comentário',type:'textarea',rows:3,required:true}]}
};
function openRecForm(kind,id){
  var spec=FORMS[kind],rec=id?findRec(id):null;
  var valores=rec?Object.assign({},rec.data):{};
  if(Array.isArray(valores.topicos))valores.topicos=valores.topicos.join('\n');
  openForm((rec?'Editar ':'Nova ')+spec.titulo.toLowerCase(),spec.fields,valores,function(data){
    if(kind==='questao'){
      data.alternativas=[data.altA,data.altB,data.altC,data.altD,data.altE];
      data.gabarito=LETRAS.indexOf(data.gabaritoLetra);
      delete data.altA;delete data.altB;delete data.altC;delete data.altD;delete data.altE;delete data.gabaritoLetra;
      data.banca='Treino';data.fonte='Questão de treino cadastrada por você (não oficial)';
      data.area='Geral';data.ano='';data.cargo='';data.favorita=false;data.revisar=false;
    }
    if(kind==='concurso'&&rec){
      var antigos=Array.isArray(rec.data.topicos)?rec.data.topicos:String(rec.data.topicos||'').split('\n').filter(Boolean);
      if(data.topicos!==rec.data.topicos&&antigos.length)data.topicosFeitos=[];
    }
    if(kind==='concurso'&&rec&&data.topicos===undefined)data.topicos=rec.data.topicos;
    if(kind==='flashcard'&&!rec){data.nivel=0;data.proximaRevisao=0;data.revisoes=0;}
    upsertRec(kind,data,id);
    toast('Salvo.');render();
  });
}

/* ---------- eventos ---------- */
function handleAct(act,el){
  var id=el.getAttribute('data-id');
  switch(act){
    case 'modal-fechar':closeModal();break;
    case 'modal-salvar':saveForm();break;
    case 'abrir':openExternal(el.getAttribute('data-url'));break;
    case 'rec-excluir':
      if(confirm('Excluir este registro?')){deleteRec(id);toast('Excluído.');render();}
      break;
    case 'banca-nova':openRecForm('banca');break;
    case 'banca-editar':openRecForm('banca',id);break;
    case 'cargo-novo':openRecForm('cargo');break;
    case 'cargo-editar':openRecForm('cargo',id);break;
    case 'concurso-novo':openRecForm('concurso');break;
    case 'concurso-editar':openRecForm('concurso',id);break;
    case 'gabarito-novo':openRecForm('gabarito');break;
    case 'gabarito-editar':openRecForm('gabarito',id);break;
    case 'tarefa-nova':openRecForm('tarefa');break;
    case 'flash-novo':openRecForm('flashcard');break;
    case 'flash-editar':openRecForm('flashcard',id);break;
    case 'material-novo':openRecForm('material');break;
    case 'material-editar':openRecForm('material',id);break;
    case 'questao-nova':openRecForm('questao');break;
    case 'questoes-mais':filters.questoes.limite+=20;render();break;
    case 'questao-fav':{var q=findRec(id);q.data.favorita=!q.data.favorita;saveState();render();break;}
    case 'questao-responder':{
      var qq=findRec(id),i=Number(el.getAttribute('data-i'));
      state.answers[id]={escolha:i,correta:i===Number(qq.data.gabarito),em:Date.now(),origem:'treino'};
      saveState();render();break;}
    case 'prova-fav':{var p=findRec(id);p.data.favorita=!p.data.favorita;saveState();render();break;}
    case 'prova-feita':{
      var pv=findRec(id);
      openForm('Registrar tentativa',[
        {name:'tentativa',label:'Resultado (ex.: 42/60 acertos)',placeholder:'42/60'},
        {name:'feitaEm',label:'Data',type:'date'}],
        {tentativa:pv.data.tentativa||'',feitaEm:pv.data.feitaEm||todayKey()},
        function(data){pv.data.feita=true;pv.data.tentativa=data.tentativa;pv.data.feitaEm=data.feitaEm;
          saveState();toast('Tentativa registrada.');render();});
      break;}
    case 'sim-iniciar':startSim();break;
    case 'sim-responder':sim.choices[sim.atual]=Number(el.getAttribute('data-i'));render();break;
    case 'sim-ir':sim.atual=Number(el.getAttribute('data-i'));render();break;
    case 'sim-anterior':if(sim.atual>0)sim.atual--;render();break;
    case 'sim-proxima':if(sim.atual<sim.questoes.length-1)sim.atual++;render();break;
    case 'sim-pausa':sim.paused=!sim.paused;render();break;
    case 'sim-cancelar':
      if(confirm('Cancelar o simulado em andamento?')){clearInterval(sim._timer);sim=null;render();}
      break;
    case 'sim-finalizar':{
      var faltam=sim.questoes.length-Object.keys(sim.choices).length;
      if(faltam>0&&!confirm('Faltam '+faltam+' questão(ões) em branco. Finalizar mesmo assim?'))break;
      finishSim();break;}
    case 'sim-novo':sim=null;render();break;
    case 'pomo-toggle':
      pomodoro.running=!pomodoro.running;
      clearInterval(pomodoro.timer);
      if(pomodoro.running)pomodoro.timer=setInterval(pomoTick,1000);
      paintPomodoro();break;
    case 'pomo-reset':
      pomodoro.running=false;clearInterval(pomodoro.timer);
      pomodoro.mode='foco';pomodoro.seconds=25*60;paintPomodoro();break;
    case 'meta-salvar':
      state.perfil.metaDiaria=Math.max(1,Number($('#meta-diaria').value)||20);
      saveState();toast('Meta salva.');render();break;
    case 'flash-virar':flashVirado=!flashVirado;render();break;
    case 'flash-acertei':case 'flash-errei':{
      var c=findRec(id);
      Object.assign(c.data,nextReview(c.data,act==='flash-acertei'));
      saveState();flashAtual=null;flashVirado=false;render();break;}
    case 'perfil-salvar':
      state.perfil.nome=$('#pf-nome').value.trim();
      state.perfil.objetivo=$('#pf-objetivo').value.trim();
      state.perfil.escolaridade=$('#pf-escolaridade').value.trim();
      state.perfil.area=$('#pf-area').value.trim();
      state.perfil.concursoAlvo=$('#pf-alvo').value;
      state.perfil.nivel=$('#pf-nivel').value;
      state.perfil.metaDiaria=Math.max(1,Number($('#pf-meta').value)||20);
      state.perfil.horasDia=Math.max(1,Math.min(12,Number($('#pf-horas').value)||2));
      state.perfil.tema=$('#pf-tema').value;
      state.perfil.fonteEscala=Number($('#pf-fonte').value)||1;
      state.perfil.altoContraste=$('#pf-contraste').checked;
      state.perfil.modoFoco=$('#pf-foco').checked;
      state.perfil.backupAutomatico=$('#pf-autobackup').checked;
      var querNotif=$('#pf-notificacoes').checked;
      state.perfil.notificacoes=querNotif;
      saveState();agendarNotificacoes(querNotif);
      toast('Perfil salvo.');render();break;

    case 'concurso-alvo':
      state.perfil.concursoAlvo=state.perfil.concursoAlvo===id?'':id;
      saveState();toast(state.perfil.concursoAlvo?'Concurso-alvo definido.':'Concurso-alvo removido.');render();break;
    case 'concurso-acompanhar':{var cc=findRec(id);cc.data.acompanhando=!cc.data.acompanhando;saveState();render();break;}
    case 'prova-folha':folha={provaId:id,escolhas:{},resultado:null};page='folha';render();break;
    case 'folha-marcar':{
      var n=Number(el.getAttribute('data-n')),L=el.getAttribute('data-letra');
      if(folha.escolhas[n]===L)delete folha.escolhas[n];else folha.escolhas[n]=L;
      folha.resultado=null;render();break;}
    case 'folha-limpar':folha.escolhas={};folha.resultado=null;render();break;
    case 'folha-corrigir':{
      var pv2=findRec(folha.provaId),gb=gabaritoDaProva(pv2);
      if(!gb){toast('Sem sequência oficial para esta prova.');break;}
      folha.resultado=gradeFolha(gb.data.respostas,folha.escolhas);
      pv2.data.feita=true;
      pv2.data.tentativa=folha.resultado.acertos+'/'+folha.resultado.validas+' válidas ('+folha.resultado.percentual+'%)';
      pv2.data.feitaEm=todayKey();
      upsertRec('tentativa',{prova:pv2.data.titulo,em:Date.now(),
        acertos:folha.resultado.acertos,validas:folha.resultado.validas,
        percentual:folha.resultado.percentual,anuladas:folha.resultado.anuladas,
        escolhas:folha.escolhas,origem:'folha-oficial'});
      saveState();toast('Folha corrigida pela sequência oficial.');render();break;}
    case 'sim-responder-ce':sim.choices[sim.atual]=el.getAttribute('data-i');render();break;
    case 'sim-branco':delete sim.choices[sim.atual];render();break;
    case 'diag-iniciar':{
      var porDisc2={};
      byKind('questao').forEach(function(q){
        (porDisc2[q.data.disciplina]=porDisc2[q.data.disciplina]||[]).push(q);});
      var poolDiag=[];
      Object.keys(porDisc2).sort().forEach(function(d){
        poolDiag=poolDiag.concat(shuffle(porDisc2[d]).slice(0,2));});
      startSim(shuffle(poolDiag),'Diagnóstico inicial • '+poolDiag.length+' questões',
        {diagnostico:true,minutos:45,formato:'multipla'});
      break;}
    case 'erros-treino':{
      var poolErros=byKind('questao').filter(function(q){
        var a=state.answers[q.id];return a&&!a.correta;});
      if(!poolErros.length){toast('Sem erros para treinar.');break;}
      startSim(shuffle(poolErros),'Treino focado nos erros • '+poolErros.length+' questões',{});
      break;}
    case 'plano-gerar':{
      var alvoId=($('#plano-concurso')||{}).value||'';
      var alvoRec=alvoId?findRec(alvoId):null;
      var dataProva=($('#plano-data')||{}).value||(alvoRec?alvoRec.data.dataProva:'');
      var horas=Math.max(1,Math.min(12,Number(($('#plano-horas')||{}).value)||2));
      if(!dataProva){toast('Escolha um concurso-alvo ou informe a data da prova.');break;}
      if(daysUntil(dataProva)<1){toast('A data da prova precisa ser futura.');break;}
      var st2=computeStats(state.records,state.answers);
      var discs=uniq(byKind('questao').map(function(q){return q.data.disciplina;})).map(function(nome){
        var v=st2.porDisciplina[nome];
        return {nome:nome,pct:v?Math.round(v.acertos/v.total*100):null};});
      var novas=buildAutoPlan({disciplinas:discs,inicio:todayKey(),dataProva:dataProva,horasDia:horas});
      if(!novas.length){toast('Não foi possível gerar o plano.');break;}
      if(!confirm('Gerar '+novas.length+' tarefa(s) até '+fmtDataBR(dataProva)+'? Tarefas automáticas futuras anteriores serão substituídas.'))break;
      state.records=state.records.filter(function(r){
        return !(r.kind==='tarefa'&&r.data.origem==='plano-automatico'&&!r.data.feita&&r.data.data>=todayKey());});
      novas.forEach(function(t){state.records.push({id:uid(),kind:'tarefa',data:t});});
      if(alvoId)state.perfil.concursoAlvo=alvoId;
      state.perfil.horasDia=horas;
      saveState();toast('Plano gerado: '+novas.length+' tarefa(s).');render();break;}
    case 'plano-redistribuir':{
      var qtd=redistributeTasks(byKind('tarefa'),todayKey(),2);
      saveState();toast(qtd+' tarefa(s) atrasada(s) redistribuída(s).');render();break;}
    case 'flash-nota':{
      var cf=findRec(id);
      Object.assign(cf.data,nextReviewGrade(cf.data,Number(el.getAttribute('data-nota'))));
      saveState();flashAtual=null;flashVirado=false;render();break;}
    case 'disc-iniciar':
      disc.inicio=Date.now();disc.texto=($('#disc-texto')||{}).value||'';
      clearInterval(disc._timer);
      disc._timer=setInterval(function(){
        var el2=$('#disc-timer');
        if(el2)el2.textContent=fmtTimer(Math.floor((Date.now()-disc.inicio)/1000));
        var tx=$('#disc-texto'),ct=$('#disc-contagem');
        if(tx&&ct)ct.textContent=tx.value.trim()?tx.value.trim().split(/\s+/).length+' palavra(s)':'';
      },1000);
      toast('Cronômetro da discursiva iniciado.');break;
    case 'disc-salvar':{
      var temaLivre=($('#disc-tema-livre')||{}).value.trim();
      var tema=temaLivre||($('#disc-tema')||{}).value||'Tema livre';
      var texto=($('#disc-texto')||{}).value.trim();
      if(!texto){toast('Escreva o texto antes de salvar.');break;}
      var rubrica=CRITERIOS_RUBRICA.map(function(c,i){
        return Math.max(0,Math.min(5,Number(($('#rub-'+i)||{}).value)||0));});
      var totalRub=rubrica.reduce(function(a,b){return a+b;},0);
      upsertRec('redacao',{tema:tema,texto:texto,rubrica:rubrica,totalRubrica:totalRub,
        em:Date.now(),tempoSeg:disc.inicio?Math.floor((Date.now()-disc.inicio)/1000):0});
      clearInterval(disc._timer);disc={tema:'',inicio:0,texto:''};
      toast('Redação salva. Rubrica: '+totalRub+'/25.');render();break;}
    case 'lei-fav':{var lm=findRec(id);lm.data.favorita=!lm.data.favorita;saveState();render();break;}
    case 'lei-salvar-nota':{
      var ln=findRec(id);
      ln.data.anotacoes=($('#lei-nota-'+id)||{}).value||'';
      saveState();toast('Marcações salvas.');break;}
    case 'relatorio-exportar':exportarRelatorio(false);break;
    case 'relatorio-imprimir':exportarRelatorio(true);break;
    case 'backup-exportar':exportBackup(false);break;
    case 'backup-compartilhar':exportBackup(true);break;
    case 'backup-importar':$('#backup-file').click();break;
    case 'limpar-progresso':
      if(confirm('Limpar respostas, simulados e caderno de erros? Catálogos e cadastros ficam.')){
        state.answers={};
        state.records=state.records.filter(function(r){return ['simulado','diagnostico','tentativa'].indexOf(r.kind)<0;});
        byKind('prova').forEach(function(p){p.data.feita=false;p.data.tentativa='';});
        saveState();toast('Progresso limpo.');render();
      }break;
    case 'restaurar-catalogos':
      if(confirm('Restaurar bancas, cargos, provas, gabaritos e questões de referência? Seu progresso e cadastros próprios ficam.')){
        var seedIds={};
        (typeof SEED_RECORDS!=='undefined'?SEED_RECORDS:[]).forEach(function(s){seedIds[s.id]=s;});
        state.records=state.records.filter(function(r){return !seedIds[r.id];});
        Object.keys(seedIds).forEach(function(sid){
          var s=seedIds[sid];
          state.records.push({id:s.id,kind:s.kind,data:JSON.parse(JSON.stringify(s.data))});
        });
        saveState();toast('Catálogos restaurados.');render();
      }break;
  }
}

function relatorioHtml(){
  var st=computeStats(state.records,state.answers);
  var prev=forecast(st,70);
  function tabela(obj){
    return Object.keys(obj||{}).sort().map(function(k){
      var v=obj[k],pct=v.total?Math.round(v.acertos/v.total*100):0;
      return '<tr><td>'+esc(k)+'</td><td>'+v.acertos+'/'+v.total+'</td><td>'+pct+'%</td></tr>';}).join('');
  }
  var sims=byKind('simulado').slice().reverse();
  var alvo=state.perfil.concursoAlvo?findRec(state.perfil.concursoAlvo):null;
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">'+
    '<title>Relatório de estudos</title><style>body{font-family:Arial,sans-serif;margin:32px;color:#17241d}'+
    'h1{color:#10251f}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #ccc;padding:8px;text-align:left}'+
    '.gold{color:#8a6d1f}</style></head><body>'+
    '<h1>Estudo para Concursos Públicos — Relatório</h1>'+
    '<p>Gerado em '+new Date().toLocaleString('pt-BR')+
    (state.perfil.nome?' • '+esc(state.perfil.nome):'')+
    (alvo?' • Concurso-alvo: '+esc(alvo.data.orgao)+' — '+esc(alvo.data.cargo||''):'')+'</p>'+
    '<p><b>Respondidas:</b> '+st.total+' • <b>Acertos:</b> '+st.acertos+
    ' • <b>Aproveitamento:</b> '+st.percentual+'% • <b>Sequência:</b> '+st.sequencia+' dia(s)</p>'+
    (prev?'<p><b>Previsão (estimativa):</b> meta de '+prev.meta+'% — faltam cerca de '+
      prev.questoesParaMeta+' acerto(s) seguidos. '+esc(prev.rotulo)+'</p>':'')+
    '<h2>Por disciplina</h2><table><tr><th>Disciplina</th><th>Acertos</th><th>%</th></tr>'+
    tabela(st.porDisciplina)+'</table>'+
    '<h2>Por dificuldade</h2><table><tr><th>Dificuldade</th><th>Acertos</th><th>%</th></tr>'+
    tabela(st.porDificuldade)+'</table>'+
    '<h2>Simulados</h2><table><tr><th>Simulado</th><th>Data</th><th>Resultado</th></tr>'+
    sims.map(function(x){return '<tr><td>'+esc(x.data.titulo||'Simulado')+'</td><td>'+fmtDate(x.data.em)+
      '</td><td>'+x.data.acertos+'/'+x.data.total+' ('+x.data.percentual+'%)</td></tr>';}).join('')+
    '</table><p class="gold">Dados calculados só das suas respostas registradas neste aparelho.</p></body></html>';
}
function exportarRelatorio(imprimir){
  var html=relatorioHtml();
  if(imprimir&&window.AndroidBridge&&AndroidBridge.printHtml){
    AndroidBridge.printHtml(html);return;
  }
  var nome='relatorio-estudos-'+todayKey()+'.html';
  if(window.AndroidBridge&&AndroidBridge.saveFile){AndroidBridge.saveFile(nome,html,'text/html');return;}
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  a.download=nome;a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
}
function agendarNotificacoes(ativar){
  try{
    if(!window.AndroidBridge||!AndroidBridge.setNotifications)return;
    if(!ativar){AndroidBridge.setNotifications(false,'[]');return;}
    var itens=[],agora=new Date();
    var amanha=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate()+1,8,0,0);
    var rev=byKind('flashcard').filter(function(c){return (c.data.proximaRevisao||0)<=amanha.getTime();}).length;
    itens.push({quando:amanha.getTime(),titulo:'Estudo Concursos',
      texto:rev>0?('Você tem '+rev+' flashcard(s) para revisar e a meta de '+(state.perfil.metaDiaria||20)+' questões.')
                 :('Meta de hoje: '+(state.perfil.metaDiaria||20)+' questões. Bons estudos!')});
    byKind('concurso').forEach(function(c){
      if(!c.data.acompanhando&&state.perfil.concursoAlvo!==c.id)return;
      [['inscricaoFim','Inscrições encerram'],['dataProva','Prova']].forEach(function(par){
        var dias=daysUntil(c.data[par[0]]);
        if(dias!=null&&dias>=1&&dias<=30){
          var alvo=new Date(c.data[par[0]]+'T09:00:00');
          alvo.setDate(alvo.getDate()-1);
          if(alvo.getTime()>Date.now())
            itens.push({quando:alvo.getTime(),titulo:'Prazo de concurso',
              texto:par[1]+' amanhã: '+(c.data.orgao||'Concurso')+' ('+fmtDataBR(c.data[par[0]])+')'});
        }
      });
    });
    AndroidBridge.setNotifications(true,JSON.stringify(itens.slice(0,20)));
  }catch(e){}
}

function exportBackup(compartilhar){
  var nome='estudo-concursos-backup-'+todayKey()+'.json';
  var texto=JSON.stringify(buildBackup(state),null,2);
  if(compartilhar&&window.AndroidBridge&&AndroidBridge.shareText){
    AndroidBridge.shareText(nome,texto,'application/json');return;
  }
  if(window.AndroidBridge&&AndroidBridge.saveFile){
    AndroidBridge.saveFile(nome,texto,'application/json');return;
  }
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([texto],{type:'application/json'}));
  a.download=nome;a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
}
function importBackupFile(file){
  var reader=new FileReader();
  reader.onload=function(){
    try{
      var records=parseBackup(JSON.parse(String(reader.result)));
      var modo=($('#backup-modo')||{}).value||'merge';
      if(modo==='replace'&&!confirm('Substituir todos os dados atuais pelo backup?'))return;
      applyBackup(state,records,modo);
      saveState();toast('Backup importado: '+records.length+' registro(s).');render();
    }catch(e){toast('Não foi possível importar: '+e.message);}
  };
  reader.readAsText(file);
}
function init(){
  loadState();
  document.addEventListener('click',function(ev){
    var navBtn=ev.target.closest('[data-nav]');
    if(navBtn){
      if(sim&&!sim.finished&&navBtn.getAttribute('data-nav')!=='simulados'&&
         !confirm('Há um simulado em andamento. Sair mesmo assim? (ele continua ao voltar)'))return;
      $('#side').classList.remove('open');$('#scrim').classList.remove('show');
      nav(navBtn.getAttribute('data-nav'));return;
    }
    var el=ev.target.closest('[data-act]');
    if(el)handleAct(el.getAttribute('data-act'),el);
  });
  document.addEventListener('change',function(ev){
    var el=ev.target;
    if(el.id==='backup-file'&&el.files&&el.files[0]){importBackupFile(el.files[0]);el.value='';return;}
    if(el.id==='pf-foto'&&el.files&&el.files[0]){
      var fotoFile=el.files[0],reader=new FileReader();
      reader.onload=function(){
        var img=new Image();
        img.onload=function(){
          var cv=document.createElement('canvas');
          var escala=Math.min(1,256/Math.max(img.width,img.height));
          cv.width=Math.round(img.width*escala);cv.height=Math.round(img.height*escala);
          cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
          state.perfil.foto=cv.toDataURL('image/jpeg',0.85);
          saveState();toast('Foto do perfil salva.');render();
        };
        img.src=String(reader.result);
      };
      reader.readAsDataURL(fotoFile);return;
    }
    var act=el.getAttribute&&el.getAttribute('data-act-change');
    if(act==='topico'){
      var c=findRec(el.getAttribute('data-id')),i=Number(el.getAttribute('data-i'));
      c.data.topicosFeitos=c.data.topicosFeitos||[];
      if(el.checked){if(c.data.topicosFeitos.indexOf(i)<0)c.data.topicosFeitos.push(i);}
      else c.data.topicosFeitos=c.data.topicosFeitos.filter(function(x){return x!==i;});
      saveState();render();return;
    }
    if(act==='erro-motivo'){
      var qid=el.getAttribute('data-id');
      if(state.answers[qid]){state.answers[qid].motivo=el.value;saveState();}
      render();return;
    }
    if(act==='tarefa-feita'){
      var t=findRec(el.getAttribute('data-id'));t.data.feita=el.checked;saveState();render();return;
    }
    /* filtros */
    var map={'f-banca':'banca','f-area':'area','f-ano':'ano','f-disciplina':'disciplina',
             'f-dificuldade':'dificuldade','f-modo':'modo','f-uf':'uf','f-status':'status','f-fav':'fav'};
    if(map[el.id]&&filters[page]){filters[page][map[el.id]]=el.value;
      if(page==='questoes')filters.questoes.limite=10;render();}
  });
  document.addEventListener('input',function(ev){
    if(ev.target.id==='f-q'&&filters[page]){
      filters[page].q=ev.target.value;
      var pos=ev.target.selectionStart;
      if(page==='questoes')filters.questoes.limite=10;
      render();
      var inp=$('#f-q');if(inp){inp.focus();try{inp.setSelectionRange(pos,pos);}catch(e){}}
    }
  });
  $('#menuBtn').addEventListener('click',function(){
    $('#side').classList.add('open');$('#scrim').classList.add('show');
  });
  $('#scrim').addEventListener('click',function(){
    $('#side').classList.remove('open');$('#scrim').classList.remove('show');
  });
  $('#searchBtn').addEventListener('click',function(){nav('busca');});
  $('#themeBtn').addEventListener('click',function(){
    state.perfil.tema=state.perfil.tema==='dark'?'light':'dark';
    saveState();render();
  });
  render();
}
if(typeof document!=='undefined'&&typeof SEED_RECORDS!=='undefined')init();
