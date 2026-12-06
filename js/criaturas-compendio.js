/* ==========================================================
   COMPÊNDIO DE CRIATURAS — Etapa 1 (catálogo visual)

   Módulo isolado. Não reescreve, não refatora e não altera nenhum
   sistema já existente do Origem do Caos (Agentes, Backup, Ficha
   de Criatura, Minhas Criaturas, Habilidades de Criaturas). Os
   registros fixos vivem em CPD_CREATURES; os adicionados pelo usuário
   são lidos das fichas persistidas por js/criaturas.js.

   Reaproveita apenas o padrão visual genérico já usado pelos
   Arquivos Secretos (.secret-wrap/.secret-header/.secret-eyebrow/
   .secret-divider/.secret-back-btn, já definidos em index.html).
   Toda classe nova é prefixada com "cpd-" para nunca colidir com
   nada existente (inclusive com ".compendio-*", já usado pelo
   Compêndio de Regras — são módulos diferentes, propositalmente
   isolados).

   O card "Compêndio de Criaturas" do lobby de Arquivos Secretos
   (#secret_card_compendio) teve somente o atributo data-secret-msg
   removido em index.html, para não ser mais capturado pelo aviso
   genérico de placeholder — nenhum outro elemento do lobby foi
   alterado. Habilidades de Criaturas continua como placeholder,
   sem nenhuma mudança.

   ---------------------------------------------------------------
   DIMENSÕES DO ORIGEM DO CAOS (não são as dimensões de Ordem
   Paranormal — nunca usar Conhecimento/Energia/Morte/Sangue/
   Medo/Realidade aqui).
   ---------------------------------------------------------------

   ESTRUTURA DE CADA CRIATURA (genérica, preparada para o futuro):
     id             -> identificador único, estável
     nome           -> nome da criatura
     dimensao       -> uma das chaves de CPD_DIMENSOES
     tipo           -> tipo/categoria (ex.: "Raposa")
     imagem         -> caminho da imagem (img/...) ou null
     descricao      -> texto livre ou null (mostra placeholder)
     fichaCompleta  -> reservado para etapa futura (ficha completa)

   ========================================================== */
(function(){
  "use strict";

  const CPD_DIMENSOES = [
    { key:"infernal",    label:"Infernal",    emoji:"🔵" },
    { key:"arkanjerial", label:"Arkanjerial",  emoji:"⚪" },
    { key:"terrena",     label:"Terrena",      emoji:"🟢" },
    { key:"carnical",    label:"Carnical",     emoji:"🔴" },
    { key:"sombria",     label:"Sombria",      emoji:"⚫" },
    { key:"perdicao",    label:"Perdição",     emoji:"🟣" },
    { key:"limbica",     label:"Límbica",      emoji:"⚪" }
  ];

  // O catálogo contém somente criaturas realmente cadastradas. Registros
  // fictícios de teste visual foram removidos para não aparecerem aos usuários.
  const CPD_CREATURES = [];

  function esc(s){
    if(typeof window.escapeHtml === "function") return window.escapeHtml(s);
    const d = document.createElement("div");
    d.textContent = (s === undefined || s === null) ? "" : String(s);
    return d.innerHTML;
  }

  function dimInfo(key){
    return CPD_DIMENSOES.find(d => d.key === key) || null;
  }

  let cpdActiveFilter = "todas";
  let cpdSearchTerm = "";
  let cpdReturnScroll = 0;
  let cpdMyCreatures = [];
  let cpdPublicCreatures = [];
  let cpdPendingPublish = new Set();
  let cpdCloudWarningShown = false;
  let cpdLoadFailed = false;
  function allCpdCreatures(){
    const own=new Map(cpdMyCreatures.map(item=>[item.id,item]));
    const published=cpdPublicCreatures.map(item=>{
      const mine=own.get(item.id);
      own.delete(item.id);
      return mine && item.isOwner ? {...(cpdPendingPublish.has(item.id)?mine:item),sourceSheetId:mine.sourceSheetId,isOwner:true} : item;
    });
    return [...CPD_CREATURES,...published,...own.values()].map(item => item.ficha && window.CRISCreatureAuto ? {...item,ficha:window.CRISCreatureAuto.normalizeCatalog(item.ficha)} : item);
  }
  function findCpdCreature(id){ return allCpdCreatures().find(c => c.id === id) || null; }
  async function loadMyCpdCreatures(){
    cpdLoadFailed=false;
    try {
      cpdMyCreatures = window.CRISCreatureSheets?.listCataloged
        ? await window.CRISCreatureSheets.listCataloged() : [];
    } catch(error) {
      console.error("[Compêndio] Falha ao ler fichas locais:",error);
      cpdMyCreatures=[];
    }
    const cloud=window.CRISCreatureCatalog;
    if(!cloud){cpdLoadFailed=true;return;}
    const first=await cloud.list();
    if(!first.ok){
      cpdLoadFailed=true;
      cpdPublicCreatures=[];
      cpdPendingPublish=new Set();
      if(!cpdCloudWarningShown && window.CRISAuth?.client){
        window.flashIndicator?.("Compêndio público indisponível. Confira a configuração do Supabase ou sua conexão.",true,4600);
        cpdCloudWarningShown=true;
      }
      return;
    }
    cpdCloudWarningShown=false;
    cpdPublicCreatures=first.items;
    try {
      if(await cloud.reconcile(cpdMyCreatures,first.items)){
        const refreshed=await cloud.list();
        if(refreshed.ok) cpdPublicCreatures=refreshed.items;
      }
      cpdPendingPublish=new Set(await cloud.pendingPublishIds());
    } catch(error) { console.error("[Compêndio] Falha na sincronização de publicações:",error); }
  }

  /* ---------- navegação entre telas ----------
     Mesmo padrão (display none/block) já usado por showWelcomeScreen/
     showAppScreen/showSecretFilesScreen e pelas telas de Criatura —
     nenhuma dessas funções existentes é alterada ou chamada aqui de
     forma que mude seu comportamento. */
  function hideAllCpdAndOtherScreens(){
    [
      "welcome_screen",
      "secret_files_screen",
      "creature_list_screen",
      "creature_sheet_screen",
      "creature_compendio_screen",
      "creature_registro_screen",
      "creature_ficha_completa_screen"
    ].forEach(id => {
      const el = document.getElementById(id);
      if(el) el.style.display = "none";
    });
  }

  async function showCompendioScreen(){
    hideAllCpdAndOtherScreens();
    cpdActiveFilter = "todas";
    cpdSearchTerm = "";
    const search = document.getElementById("cpd_search");
    if(search) search.value = "";
    renderCpdFilters();
    document.getElementById("creature_compendio_screen").style.display = "block";
    const grid=document.getElementById("cpd_grid");
    if(grid) grid.innerHTML='<div class="cpd-empty">Carregando compêndio…</div>';
    await loadMyCpdCreatures();
    renderCpdGrid();
  }

  function backToSecretFilesFromCpd(){
    window.CRISCreatureNav.open("minhas");
  }

  /* ---------- filtro por dimensão ---------- */
  function renderCpdFilters(){
    const wrap = document.getElementById("cpd_filters");
    if(!wrap) return;
    if(wrap.dataset.cpdBuilt === "1"){ updateCpdFilterActive(); return; }

    wrap.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "cpd-filter-btn";
    allBtn.dataset.cpdFilter = "todas";
    allBtn.textContent = "Todas";
    wrap.appendChild(allBtn);

    CPD_DIMENSOES.forEach(d => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cpd-filter-btn cpd-dim-" + d.key;
      btn.dataset.cpdFilter = d.key;
      btn.innerHTML = `<span class="cpd-filter-dot" aria-hidden="true"></span>${esc(d.label)}`;
      wrap.appendChild(btn);
    });

    wrap.querySelectorAll(".cpd-filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        cpdActiveFilter = btn.dataset.cpdFilter;
        updateCpdFilterActive();
        renderCpdGrid();
      });
    });

    wrap.dataset.cpdBuilt = "1";
    updateCpdFilterActive();
  }
  function updateCpdFilterActive(){
    document.querySelectorAll(".cpd-filter-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.cpdFilter === cpdActiveFilter);
    });
  }

  /* ---------- card da criatura ----------
     Etapa de design: só o MARKUP/CSS do card muda (imagem à esquerda,
     informações ao centro, botão "Ficha" à direita, com identidade
     visual da dimensão no fundo). Os dados usados continuam sendo
     exatamente os mesmos campos de sempre (nome/dimensao/tipo/imagem/
     id) — nenhum campo novo, nenhuma estrutura de registro alterada.
     "Criatura - {tipo}" é só o texto exibido nesta linha do card
     (mesmo padrão de referência "Criatura - Grande" citado no pedido);
     o dado bruto salvo continua sendo somente o tipo (ex.: "Raposa"). */
  function cpdTipoLabel(tipo){
    return tipo ? "Criatura - " + tipo : "Tipo não catalogado";
  }
  function buildCpdCard(c){
    const dim = dimInfo(c.dimensao);
    const card = document.createElement("div");
    card.className = "cpd-card" + (dim ? " cpd-dim-" + dim.key : "");
    card.innerHTML = `
      <div class="cpd-card-texture" aria-hidden="true"></div>
      <div class="cpd-card-photo">
        ${c.imagem ? `<img src="${esc(c.imagem)}" alt="${esc(c.nome)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">` : ""}
        <div class="cpd-card-photo-fallback" style="${c.imagem ? "display:none;" : ""}">Sem Registro Visual</div>
      </div>
      <div class="cpd-card-body">
        <div class="cpd-card-name">${esc(c.nome)}</div>
        <div class="cpd-card-dim">${dim ? dim.emoji + " " + esc(dim.label) : "Dimensão não catalogada"}</div>
        <div class="cpd-card-tipo">${esc(cpdTipoLabel(c.tipo))}</div>
      </div>
      <div class="cpd-card-action">
        <button type="button" class="cpd-card-btn" data-cpd-open="${esc(c.id)}">Ficha</button>
        <button type="button" class="cpd-card-btn cpd-card-secondary" data-cpd-convert="${esc(c.id)}">Criar ficha</button>
        ${c.isOwner || c.sourceSheetId ? `<button type="button" class="cpd-card-btn cpd-card-remove" data-cpd-remove="${esc(c.id)}">Retirar</button>` : ""}
      </div>
    `;
    return card;
  }
  function wireCpdCardButtons(scope){
    scope.querySelectorAll("[data-cpd-open]").forEach(btn => {
      btn.addEventListener("click", () => {
        cpdReturnScroll = window.scrollY || 0;
        const id = btn.dataset.cpdOpen;
        const c = findCpdCreature(id);
        // Só criaturas com registro completo (Etapa 2 — ver campo "ficha")
        // abrem a nova Ficha de Criatura; as demais continuam exatamente
        // como antes, no registro simples (placeholder).
        if(c && c.ficha && typeof window.CPD_showFichaCompleta === "function"){
          window.CPD_showFichaCompleta(id);
        } else {
          showCpdRegistro(id);
        }
      });
    });
    scope.querySelectorAll("[data-cpd-convert]").forEach(btn => {
      btn.addEventListener("click", () => convertCpdCreature(btn.dataset.cpdConvert, btn));
    });
    scope.querySelectorAll("[data-cpd-remove]").forEach(btn => {
      btn.addEventListener("click", () => removeCpdCreature(btn.dataset.cpdRemove, btn));
    });
  }
  async function convertCpdCreature(id, button){
    const creature = findCpdCreature(id);
    if(!creature || !window.CRISCreatureSheets?.createFromCatalog) return false;
    if(button) button.disabled = true;
    try{
      await window.CRISCreatureSheets.createFromCatalog(creature);
      if(typeof window.flashIndicator === "function") window.flashIndicator("✓ Ficha editável criada em Minhas Criaturas.",false,3200);
      return true;
    }catch(e){
      console.error("[Compêndio] Erro ao criar ficha:",e);
      if(typeof window.flashIndicator === "function") window.flashIndicator("Não foi possível criar a ficha desta criatura.",true,3600);
      return false;
    }finally{ if(button) button.disabled = false; }
  }
  async function removeCpdCreature(id, button){
    const creature=findCpdCreature(id);
    if(!creature || !(creature.isOwner || creature.sourceSheetId)) return false;
    if(button) button.disabled=true;
    try{
      let saved=false;
      if(creature.sourceSheetId && window.CRISCreatureSheets?.setCataloged) saved=await window.CRISCreatureSheets.setCataloged(creature.sourceSheetId,false);
      else if(creature.isOwner && window.CRISCreatureCatalog?.unpublish) saved=!!(await window.CRISCreatureCatalog.unpublish(creature.id))?.ok;
      if(!saved) throw new Error('Não foi possível retirar a publicação.');
      await loadMyCpdCreatures();returnToCompendioScreen();renderCpdGrid();
      window.flashIndicator?.('Publicação retirada do Compêndio. A ficha privada foi mantida.',false,4000);return true;
    }catch(e){console.error('[Compêndio] Erro ao retirar criatura:',e);window.flashIndicator?.('Não foi possível retirar esta criatura do Compêndio.',true,3500);return false;}
    finally{if(button) button.disabled=false;}
  }

  function buildCpdSection(dim, list){
    const section = document.createElement("div");
    section.className = "cpd-section" + (dim ? " cpd-dim-" + dim.key : "");
    section.innerHTML = `
      <div class="cpd-section-header">
        <span class="cpd-section-dot"></span>
        <h3>${dim ? esc(dim.label) : ""}</h3>
        <span class="cpd-section-count">${list.length} registro(s)</span>
      </div>
    `;
    const body = document.createElement("div");
    body.className = "cpd-flat-grid";
    if(list.length === 0){
      body.innerHTML = '<div class="cpd-empty cpd-empty-inline">Nenhum registro catalogado nesta dimensão.</div>';
    } else {
      list.forEach(c => body.appendChild(buildCpdCard(c)));
    }
    section.appendChild(body);
    return section;
  }

  function renderCpdGrid(){
    const container = document.getElementById("cpd_grid");
    if(!container) return;
    container.innerHTML = "";
    if(cpdLoadFailed){
      const notice=document.createElement("div");
      notice.className="cpd-empty";
      notice.textContent="Não foi possível carregar o catálogo público. ";
      const retry=document.createElement("button");
      retry.className="cpd-card-btn"; retry.textContent="Tentar novamente";
      retry.onclick=()=>showCompendioScreen();
      notice.appendChild(retry); container.appendChild(notice);
      if(!allCpdCreatures().length) return;
    }

    const term = cpdSearchTerm.trim().toLowerCase();

    if(term){
      const results = allCpdCreatures().filter(c => {
        if(cpdActiveFilter !== "todas" && c.dimensao !== cpdActiveFilter) return false;
        return c.nome.toLowerCase().includes(term);
      });
      if(results.length === 0){
        container.innerHTML = '<div class="cpd-empty">Nenhuma criatura encontrada.</div>';
        return;
      }
      const flat = document.createElement("div");
      flat.className = "cpd-flat-grid";
      results.forEach(c => flat.appendChild(buildCpdCard(c)));
      container.appendChild(flat);
      wireCpdCardButtons(container);
      return;
    }

    if(cpdActiveFilter === "todas"){
      let visibleSections = 0;
      CPD_DIMENSOES.forEach(dim => {
        const list = allCpdCreatures().filter(c => c.dimensao === dim.key);
        if(list.length){
          container.appendChild(buildCpdSection(dim, list));
          visibleSections++;
        }
      });
      if(!visibleSections) container.innerHTML = '<div class="cpd-empty">Nenhuma criatura catalogada ainda.</div>';
      wireCpdCardButtons(container);
      return;
    }

    const dim = dimInfo(cpdActiveFilter);
    const list = allCpdCreatures().filter(c => c.dimensao === cpdActiveFilter);
    container.appendChild(buildCpdSection(dim, list));
    wireCpdCardButtons(container);
  }

  /* ---------- registro da criatura (placeholder, sem ficha completa) ---------- */
  function showCpdRegistro(id){
    const c = findCpdCreature(id);
    if(!c) return;
    const dim = dimInfo(c.dimensao);

    document.getElementById("cpd_reg_nome").textContent = c.nome || "Não catalogado";
    document.getElementById("cpd_reg_dim").innerHTML = dim ? dim.emoji + " " + esc(dim.label) : "Dimensão não catalogada";
    document.getElementById("cpd_reg_tipo").textContent = c.tipo || "Tipo não catalogado";
    document.getElementById("cpd_reg_desc").textContent = c.descricao || "Em desenvolvimento.";
    document.getElementById("cpd_reg_ficha").textContent = c.fichaCompleta || "Em desenvolvimento.";
    const convert = document.getElementById("cpd_reg_convert");
    const remove = document.getElementById("cpd_reg_remove");
    if(convert) convert.dataset.cpdId = id;
    if(remove){remove.hidden = !(c.isOwner || c.sourceSheetId);remove.dataset.cpdId = id;}

    const photo = document.getElementById("cpd_reg_photo");
    const fallback = document.getElementById("cpd_reg_photo_fallback");
    if(photo && fallback){
      if(c.imagem){
        photo.onerror = () => { photo.style.display = "none"; fallback.style.display = "flex"; };
        photo.src = c.imagem;
        photo.alt = c.nome || "";
        photo.style.display = "block";
        fallback.style.display = "none";
      } else {
        photo.removeAttribute("src");
        photo.style.display = "none";
        fallback.style.display = "flex";
      }
    }

    window.ODCFullArt?.attach(photo?.parentElement,c.imagemOriginal,c.imagem,c.nome);
    const regScreen = document.getElementById("creature_registro_screen");
    if(regScreen){
      regScreen.className = regScreen.className.replace(/\bcpd-dim-\S+/g, "").trim();
      if(dim) regScreen.classList.add("cpd-dim-" + dim.key);
    }

    hideAllCpdAndOtherScreens();
    if(regScreen) regScreen.style.display = "block";
    window.scrollTo(0, 0);
  }

  function returnToCompendioScreen(){
    hideAllCpdAndOtherScreens();
    const screen = document.getElementById("creature_compendio_screen");
    if(screen) screen.style.display = "block";
    window.scrollTo(0, cpdReturnScroll);
  }

  /* ---------- wiring geral ---------- */
  function wireCompendioModule(){
    const card = document.getElementById("secret_card_compendio");
    if(card) card.addEventListener("click", showCompendioScreen);
    document.getElementById("cpd_refresh")?.addEventListener("click",async e=>{
      const button = e.currentTarget;
      button.disabled=true;
      try{await loadMyCpdCreatures();renderCpdGrid();}
      finally{button.disabled=false;}
    });
    document.addEventListener("visibilitychange",()=>{
      if(!document.hidden && document.getElementById("creature_compendio_screen")?.style.display==="block")
        loadMyCpdCreatures().then(renderCpdGrid);
    });

    const backBtn = document.getElementById("cpd_back_btn");
    if(backBtn) backBtn.addEventListener("click", backToSecretFilesFromCpd);

    const regBackBtn = document.getElementById("cpd_reg_back_btn");
    if(regBackBtn) regBackBtn.addEventListener("click", returnToCompendioScreen);
    document.getElementById("cpd_reg_convert")?.addEventListener("click", e => convertCpdCreature(e.currentTarget.dataset.cpdId,e.currentTarget));
    document.getElementById("cpd_reg_remove")?.addEventListener("click", e => removeCpdCreature(e.currentTarget.dataset.cpdId,e.currentTarget));

    const search = document.getElementById("cpd_search");
    if(search){
      search.addEventListener("input", () => {
        cpdSearchTerm = search.value || "";
        renderCpdGrid();
      });
    }
  }

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", wireCompendioModule);
  } else {
    wireCompendioModule();
  }

  /* ---------- ponte somente-leitura para js/criaturas-ficha.js ----------
     Não expõe CPD_CREATURES/CPD_DIMENSOES diretamente (evita qualquer
     módulo externo mutá-los por engano) — apenas getters e a navegação
     de volta, reaproveitando showCompendioScreen já existente. */
  window.__cpdGetCreature = findCpdCreature;
  window.__cpdGetDimInfo = dimInfo;
  window.CPD_convertCreature = convertCpdCreature;
  window.CPD_removeCreature = removeCpdCreature;
  window.CPD_refreshIfVisible = async function(){
    if(document.getElementById("creature_compendio_screen")?.style.display !== "block") return;
    await loadMyCpdCreatures();
    renderCpdGrid();
  };
  window.__cpdBackToCompendioScreen = async function(){
    returnToCompendioScreen();
    await loadMyCpdCreatures();
    renderCpdGrid();
  };
})();
