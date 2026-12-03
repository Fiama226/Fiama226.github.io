'use strict';

(function () {

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const html = document.documentElement;

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* stockage indisponible */ } }
  };

  // même normalisation que build.mjs : sans accents, en minuscules
  const plain = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();



  /* ---------- barre latérale (mobile) ---------- */

  const sidebar = $('[data-sidebar]');
  const sidebarBtn = $('[data-sidebar-btn]');

  sidebarBtn.addEventListener('click', function () {
    const open = sidebar.classList.toggle('active');
    sidebarBtn.setAttribute('aria-expanded', String(open));
  });



  /* ---------- thème clair / sombre ---------- */

  const themeMeta = $('meta[name="theme-color"]');
  const syncThemeMeta = () => themeMeta && themeMeta.setAttribute('content', html.dataset.theme === 'light' ? '#ffffff' : '#1e1e1f');
  syncThemeMeta();

  $('[data-theme-btn]').addEventListener('click', function () {
    const next = html.dataset.theme === 'light' ? 'dark' : 'light';
    html.dataset.theme = next;
    store.set('portfolio-theme', next);
    syncThemeMeta();
  });



  /* ---------- langue : on garde l'onglet ouvert en changeant de version ---------- */

  $$('[data-lang-btn]').forEach(function (link) {
    link.addEventListener('click', function () {
      store.set('portfolio-lang', link.dataset.langBtn);
      link.href = link.getAttribute('href').split('#')[0] + location.hash;
    });
  });



  /* ---------- animations d'apparition ---------- */

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let revealObserver = null;

  if (!reducedMotion && 'IntersectionObserver' in window) {
    $$('.service-item, .timeline-item, .ref-group, .skills-item, .contact-card, .tech').forEach((el) => el.classList.add('reveal'));
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
  }

  const observeReveals = () => revealObserver && $$('article.active .reveal:not(.in)').forEach((el) => revealObserver.observe(el));



  /* ---------- fiche projet ---------- */

  const modal = $('[data-project-modal]');
  const modalBody = $('[data-modal-body]');

  function openProject(slug) {
    const link = $$('[data-project]').find((a) => a.dataset.project === slug);
    if (!link) return false;
    modalBody.innerHTML = $('.project-detail', link.parentElement).innerHTML;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    return true;
  }

  // l'adresse revient à #portfolio dès la fermeture, sans attendre l'événement « close »
  function closeProject() {
    if (modal.open) modal.close();
    if (location.hash.indexOf('#portfolio/') === 0) history.replaceState(null, '', '#portfolio');
  }

  $('[data-modal-close]').addEventListener('click', closeProject);

  // clic sur le fond assombri
  modal.addEventListener('click', (event) => { if (event.target === modal) closeProject(); });

  // fermeture par la touche Échap ; ignorée si une autre fiche a été ouverte entre-temps
  modal.addEventListener('close', function () { if (!modal.open) closeProject(); });



  /* ---------- navigation par onglets, avec une adresse par onglet ---------- */

  const pages = $$('[data-page]');
  const navLinks = $$('[data-nav-link]');
  const pageNames = pages.map((page) => page.dataset.page);
  let currentPage = null;

  function showPage(name) {
    if (name === currentPage) return;
    currentPage = name;

    pages.forEach((page) => page.classList.toggle('active', page.dataset.page === name));

    navLinks.forEach(function (link) {
      const active = link.dataset.pageTarget === name;
      link.classList.toggle('active', active);
      if (active) { link.setAttribute('aria-current', 'page'); } else { link.removeAttribute('aria-current'); }
    });

    window.scrollTo(0, 0);
    observeReveals();
  }

  function route() {
    let hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch (e) { /* adresse mal formée : on garde telle quelle */ }
    const parts = hash.split('/');
    const name = pageNames.indexOf(parts[0]) !== -1 ? parts[0] : 'about';

    showPage(name);

    if (name === 'portfolio' && parts[1]) {
      if (!openProject(parts[1])) history.replaceState(null, '', '#portfolio');
    } else if (modal.open) {
      modal.close();
    }
  }

  window.addEventListener('hashchange', route);



  /* ---------- portfolio : filtre par catégorie + recherche ---------- */

  const filterItems = $$('[data-filter-item]');
  const filterBtns = $$('[data-filter-btn]');
  const select = $('[data-select]');
  const selectItems = $$('[data-select-item]');
  const selectValue = $('[data-select-value]');
  const searchInput = $('[data-project-search]');
  const emptyMessage = $('[data-project-empty]');
  let activeKey = 'all';

  function applyFilter() {
    const query = plain(searchInput.value);
    let visible = 0;

    filterItems.forEach(function (item) {
      const match = (activeKey === 'all' || item.dataset.categoryKey === activeKey)
        && (!query || item.dataset.search.indexOf(query) !== -1);
      item.classList.toggle('active', match);
      if (match) visible++;
    });

    emptyMessage.hidden = visible > 0;
  }

  function setCategory(key) {
    activeKey = key;
    filterBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.filterKey === key));
    const current = selectItems.find((btn) => btn.dataset.filterKey === key);
    if (current) selectValue.textContent = current.textContent;
    applyFilter();
  }

  function toggleSelect(open) {
    select.classList.toggle('active', open);
    select.setAttribute('aria-expanded', String(select.classList.contains('active')));
  }

  filterBtns.forEach((btn) => btn.addEventListener('click', () => setCategory(btn.dataset.filterKey)));

  select.addEventListener('click', () => toggleSelect());

  selectItems.forEach(function (btn) {
    btn.addEventListener('click', function () {
      toggleSelect(false);
      setCategory(btn.dataset.filterKey);
    });
  });

  searchInput.addEventListener('input', applyFilter);

  // clic sur une étiquette de technologie : on filtre dessus
  document.addEventListener('click', function (event) {
    const tag = event.target.closest('[data-tag]');
    if (!tag) return;
    searchInput.value = tag.dataset.tag;
    setCategory('all');
    searchInput.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
  });



  /* ---------- copier dans le presse-papiers ---------- */

  const toast = $('[data-toast]');
  let toastTimer = null;

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);

    return new Promise(function (resolve, reject) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const done = document.execCommand('copy');
      area.remove();
      if (done) { resolve(); } else { reject(new Error('copy failed')); }
    });
  }

  document.addEventListener('click', function (event) {
    const btn = event.target.closest('[data-copy]');
    if (!btn) return;

    copyText(btn.dataset.copy).then(function () {
      toast.textContent = toast.dataset.copied;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
    }).catch(function () { /* copie refusée par le navigateur : le lien reste utilisable */ });
  });



  /* ---------- impression ---------- */

  $$('[data-print]').forEach((btn) => btn.addEventListener('click', () => window.print()));



  route();

})();
