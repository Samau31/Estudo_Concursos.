# Estudo para Concursos Públicos — APK Android

Versão Android autônoma do aplicativo "Estudo para Concursos Públicos"
(slug `estudo-para-concursos-publicos` no Muse): WebView com HTML/CSS/JS em
`assets/`, dados salvos no próprio aparelho (localStorage do WebView),
**sem permissão de INTERNET** e sem sincronização com a versão do Muse.
Links oficiais de editais/provas/gabaritos/leis abrem no navegador externo.
Única permissão declarada: `POST_NOTIFICATIONS`, solicitada em tempo de
execução somente se o usuário ativar os lembretes locais no perfil.

## Versão 2.0.0 (três fases)
- **Fase 1:** 16 editais verificados com filtros, contagem regressiva e
  alertas; 42 provas oficiais/42 gabaritos; folha de respostas com correção
  automática nas 11 provas com sequência oficial (anuladas fora da conta);
  simulado fiel à banca (certo/errado com penalidade estilo Cebraspe, blocos,
  mínimo de eliminação, nota bruta/líquida, nota de corte estimada);
  estatísticas da amostra de provas.
- **Fase 2:** diagnóstico inicial por disciplina; plano automático até a
  prova com redistribuição de atrasadas; revisão espaçada
  esqueci/difícil/bom/fácil; caderno de erros com motivos e treino focado;
  previsão de desempenho rotulada como estimativa; discursiva/redação com
  temas, cronômetro, rubrica e histórico.
- **Fase 3:** perfil com foto, concurso-alvo e nível; painel com alertas e
  gráficos; relatório HTML exportável/imprimível (PDF pelo Android); lei
  seca com 14 referências oficiais, favoritos e marcações; modo foco, alto
  contraste e fonte ajustável; notificações locais; widget de tela inicial;
  backup automático local diário e backup JSON compatível com o Muse
  (inclui redação, diagnóstico e tentativa).

## Conteúdo embutido (assets/seed.js)
Extraído da versão do Muse pela ação `getstate` em 2026-12-27, somente
registros de referência (sem perfil, progresso ou dados pessoais):
58 bancas, 35 cargos, 16 editais verificados, 42 provas oficiais com
gabaritos (Cebraspe 11, Quadrix 11, Vunesp 5, IBFC 3, Cesgranrio 7,
Idecan 3, Fundatec 1, Consulpam 1), 300 questões de treino originais
comentadas e 14 referências de lei seca. IDs da 1.0.0 preservados: a
atualização instala por cima e a migração acrescenta as referências novas
sem duplicar nem apagar o progresso do aparelho.

## Estrutura
- `assets/` — index.html, app.css, app.js, seed.js
- `src/br/estudoconcursos/app/` — MainActivity (WebView, arquivos, backup,
  notificações, widget, impressão), NotificationReceiver, widget
- `res/`, `AndroidManifest.xml` (APK direto, targetSdk 34),
  `play/AndroidManifest.xml` (AAB, targetSdk 36)
- `tests/test_logic.js`, `tests/smoke_dom.js` — testes em Node
- `scripts/build_apk.sh` — APK assinado (aapt2 → javac → d8 → zipalign →
  apksigner), toolchain de `../controle-financeira-apk/toolchain`
- `scripts/build_play_aab.sh` — AAB assinado mirando API 36, reaproveitando
  a toolchain de `../gestao-pro-apk/play-toolchain` (bundletool)

## Build
```bash
node tests/test_logic.js && node tests/smoke_dom.js
scripts/build_apk.sh       # ~/workspace/your_files/estudo-concursos-apk/EstudoConcursos.apk
scripts/build_play_aab.sh  # ~/workspace/your_files/estudo-concursos-apk/EstudoConcursos.aab
```

Backup JSON no formato de registros da versão do Muse
(`{records:[{kind,data}]}`), como ponte entre as versões.
A keystore de assinatura (`estudo-concursos.keystore`) e
`keystore.properties` ficam neste projeto e **não** devem ser distribuídos;
são necessários para assinar atualizações futuras com a mesma assinatura.
