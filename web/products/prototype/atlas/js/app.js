/* 展厅外壳：数据绑定、展品详情、路线视图切换、深链与键盘操作。
 *
 * 这是一个隔离原型：只读 product-lineage 数据；不写生产 L5 状态，
 * 不接 M5 / campaign / AI / 后端。三维场景仅由 hall.js 自己持有。
 */
(function (global) {
  'use strict';

  var Data = global.AtlasData;
  var appEl;
  var refs = {};
  var state = {
    hall: null,
    routeMap: null,
    selectedId: null,
    detailOpen: false,
    routeReturnDetail: null,
    view: 'hall'
  };
  var toastTimer = 0;

  function $(id) { return document.getElementById(id); }

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function categoryOf(product) {
    return (Data && Data.categoryOf) ? Data.categoryOf(product) : { label: '未分类', en: 'UNCLASSIFIED', color: '#8a9299' };
  }

  function exhibitFor(productId) {
    if (!Data) return null;
    var list = Data.exhibits || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].productId === productId) return list[i];
    }
    return null;
  }

  function badgeHtml(presentation, label) {
    if (presentation === 'mixed') {
      return '<span class="badge badge-mixed">' + esc(label || '含待核验环节') + '</span>';
    }
    if (presentation === 'formal') {
      return '<span class="badge badge-formal">' + esc(label || '已准入') + '</span>';
    }
    if (presentation === 'hidden') {
      return '<span class="badge badge-hidden">' + esc(label || '未准入') + '</span>';
    }
    return '<span class="badge badge-plain">' + esc(label || '未标注') + '</span>';
  }

  function toast(text) {
    if (!refs.toast) return;
    refs.toast.textContent = text;
    refs.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      refs.toast.classList.remove('is-show');
    }, 2800);
  }

  function visibleRoutes(detail) {
    return (detail && detail.routes || []).filter(function (m) { return m.admission && m.admission.visible; });
  }

  function routeTargetFor(meta, productId) {
    if (!meta || !meta.route) return '';
    var group = Data.groupForProduct(productId);
    if (group) return 'group:' + group.key + ':' + meta.route.routeId;
    return 'product:' + productId + ':' + meta.route.routeId;
  }

  function pendingNames(metas) {
    var names = [];
    (metas || []).forEach(function (m) {
      ((m.admission && m.admission.pendingProcesses) || []).forEach(function (p) {
        var name = p && (p.name || p.processId);
        if (name && names.indexOf(name) === -1) names.push(name);
      });
    });
    return names;
  }

  function aggregatePresentation(metas) {
    if (!metas || !metas.length) return 'hidden';
    if (metas.some(function (m) { return m.admission && m.admission.presentation === 'mixed'; })) return 'mixed';
    if (metas.every(function (m) { return m.admission && m.admission.presentation === 'formal'; })) return 'formal';
    return 'hidden';
  }

  function metaLine(metas, extra) {
    var pending = pendingNames(metas);
    var text = (metas ? metas.length : 0) + ' 条路线';
    if (pending.length) text += ' · 待核验：' + pending.join('、');
    if (extra) text += ' · ' + extra;
    return '<span class="meta-line">' + esc(text) + '<br>routes.js · admission-rules.js</span>';
  }

  /* ---------- 展品目录 ---------- */

  function renderIndex() {
    var list = (Data && Data.exhibits) || [];
    var html = '';
    list.forEach(function (ex) {
      var product = Data.product(ex.productId);
      if (!product) return;
      var cat = categoryOf(product);
      html += '<button class="exhibit-card" data-exhibit="' + esc(ex.productId) + '" ' +
        'style="--ex-cat:' + cat.color + '" aria-pressed="false">' +
        '<span class="ex-no">' + esc(ex.no) + '<i aria-hidden="true"></i></span>' +
        '<span class="ex-name">' + esc(product.name) + '</span>' +
        '<span class="ex-cat">' + esc(cat.label) + '</span>' +
        '<span class="ex-caption">' + esc(ex.caption) + '</span>' +
        '</button>';
    });
    refs.indexTrack.innerHTML = html;
  }

  function setActiveCard(id) {
    if (!refs.indexTrack) return;
    Array.prototype.forEach.call(refs.indexTrack.querySelectorAll('.exhibit-card'), function (card) {
      var on = card.getAttribute('data-exhibit') === id;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var active = refs.indexTrack.querySelector('.exhibit-card[data-exhibit="' + id + '"]');
    if (active && active.scrollIntoView) {
      try { active.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (err) { /* ignore */ }
    }
  }

  /* ---------- 展品详情 ---------- */

  function openDetail(productId, options) {
    var opts = options || {};
    var detail = Data.productDetail(productId);
    if (!detail) return;
    var exhibit = exhibitFor(productId);
    var cat = detail.category;
    var routes = visibleRoutes(detail);
    var displayNo = exhibit ? exhibit.no : '—';

    state.selectedId = productId;
    state.detailOpen = true;
    if (state.hall) state.hall.setSelected(productId);
    setActiveCard(productId);

    refs.detail.hidden = false;
    refs.hallView.classList.add('is-detail');
    refs.detail.style.setProperty('--cat', cat.color);
    refs.detailNo.textContent = displayNo;
    refs.detailCat.textContent = cat.en + ' · ' + cat.label;
    refs.detailName.textContent = detail.product.name;
    refs.detailEn.textContent = detail.product.nameEn || '';
    refs.detailSummary.textContent = detail.summary || detail.product.definition || '';

    var firstTarget = routes.length ? routeTargetFor(routes[0], productId) : '';
    refs.detailActions.innerHTML =
      '<button class="btn-primary" data-open-route="' + esc(firstTarget) + '"' + (firstTarget ? '' : ' disabled') + '>' +
        '查看工艺路线 <span aria-hidden="true">→</span>' +
      '</button>' +
      '<button class="btn-ghost" data-detail-action="reset-view">重置视角</button>';

    var factsHtml = '';
    if (detail.formalFacts.length) {
      detail.formalFacts.forEach(function (f) {
        var type = (detail.factTypeLabels && detail.factTypeLabels[f.type]) || f.type || '事实';
        var source = f.sourceTitles && f.sourceTitles.length ? f.sourceTitles.join(' / ') : 'facts.js';
        factsHtml += '<li>' + esc(f.text) + '<span class="fact-meta">' + esc(type) + ' · ' + esc(source) + '</span></li>';
      });
    } else {
      factsHtml = '<li>' + esc(detail.product.definition || detail.summary || '') +
        '<span class="fact-meta">products.js · 定义（该产品登记状态：' +
        esc(detail.product.reviewStatus || '未登记') + '）</span></li>' +
        '<li class="fact-empty">facts.js 中暂无本展品的已核验逐条事实；此处只显示产品定义，不补写工艺结论。</li>';
    }
    refs.detailFacts.innerHTML = factsHtml;

    var routesHtml = '';
    if (routes.length) {
      routes.forEach(function (m) {
        var pending = pendingNames([m]);
        routesHtml += '<div class="route-row">' +
          '<div><span class="rr-name">' + esc(m.route.name) + '</span>' +
            '<div class="rr-meta">' + badgeHtml(m.admission.presentation, m.admission.presentation === 'mixed' ? '含待核验' : '已准入') +
            '<span>' + ((m.route.edgeIds || []).length) + ' 条连线</span>' +
            (pending.length ? '<span>待核验：' + esc(pending.join('、')) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<button data-open-route="' + esc(routeTargetFor(m, productId)) + '" aria-label="查看 ' + esc(m.route.name) + ' 路线">→</button>' +
        '</div>';
      });
    } else {
      routesHtml = '<p class="fact-empty">该产品当前没有可展示的准入路线；draft 路线不进入展厅视图。</p>';
    }
    var hiddenCount = (detail.routes || []).length - routes.length;
    if (hiddenCount > 0) {
      routesHtml += '<p class="fact-empty">另有 ' + hiddenCount + ' 条未准入路线已隐藏，不在此处画成已确认知识。</p>';
    }
    refs.detailRoutes.innerHTML = routesHtml;

    var sourceHtml = '';
    var sourceNames = [];
    detail.formalFacts.forEach(function (f) {
      (f.sourceTitles || []).forEach(function (s) { if (s && sourceNames.indexOf(s) === -1) sourceNames.push(s); });
    });
    (detail.standards || []).forEach(function (s) {
      sourceHtml += '<span class="source-chip"><strong>标准</strong>' + esc(s) + '</span>';
    });
    sourceNames.forEach(function (s) {
      sourceHtml += '<span class="source-chip"><strong>来源</strong>' + esc(s) + '</span>';
    });
    if (!sourceHtml) {
      sourceHtml = '<span class="source-chip"><strong>数据</strong>products.js</span>' +
        '<span class="source-chip"><strong>定义</strong>products.js</span>';
    }
    refs.detailSources.innerHTML = sourceHtml;

    var pendingFacts = detail.pendingFactCount || 0;
    refs.detailNote.textContent = '数据只读：products.js / facts.js / routes.js / processes.js；审核状态由 admission-rules.js 计算。' +
      (pendingFacts ? ' 另有 ' + pendingFacts + ' 条 draft 事实未显示。' : '') +
      ' 展品为程序化几何示意，不代表工程模型。';

    if (opts.keepScroll !== true) refs.detailScroll.scrollTop = 0;
  }

  function closeDetail(clearSelection) {
    refs.detail.hidden = true;
    refs.hallView.classList.remove('is-detail');
    state.detailOpen = false;
    if (clearSelection) {
      state.selectedId = null;
      setActiveCard(null);
      if (state.hall) state.hall.setSelected(null);
    }
  }

  /* ---------- 路线视图 ---------- */

  function setView(view) {
    state.view = view;
    appEl.setAttribute('data-view', view === 'route' ? 'route' : 'hall');
    if (view === 'route') {
      refs.hallView.hidden = true;
      refs.routeView.hidden = false;
      if (state.hall) state.hall.setActive(false);
    } else {
      refs.routeView.hidden = true;
      refs.hallView.hidden = false;
      if (state.hall) state.hall.setActive(true);
    }
    setNavActive(view === 'route' ? state.currentNavKey : 'hall');
  }

  function setNavActive(key) {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-link'), function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-nav') === key);
    });
  }

  function fillGroupHead(gm) {
    refs.routeKicker.textContent = gm.group.kicker;
    refs.routeTitle.textContent = gm.group.title;
    refs.routeLede.textContent = gm.group.lede;
  }

  function updateRouteHeadMeta(activeMeta, metas) {
    var list = metas && metas.length ? metas : (activeMeta ? [activeMeta] : []);
    var presentation = aggregatePresentation(list);
    var pending = pendingNames(list);
    refs.routeHeadMeta.innerHTML =
      badgeHtml(presentation, presentation === 'mixed' ? '含待核验环节' : (presentation === 'formal' ? '已准入' : '未准入')) +
      metaLine(list, pending.length ? 'draft 只标注、不画成结论' : '');
  }

  function openGroup(key, routeId, fromDetail) {
    var gm = Data.groupMeta(key);
    if (!gm) { toast('未找到路线分组：' + key); return; }
    var metas = gm.routes.filter(function (m) { return m.admission.visible; });
    if (!metas.length) { toast('该分组暂无可展示的准入路线'); return; }
    state.currentNavKey = key;
    state.routeReturnDetail = fromDetail ? state.selectedId : null;
    closeDetail(false);
    fillGroupHead(gm);
    refs.routeHeadMeta.innerHTML = badgeHtml(aggregatePresentation(metas), '含待核验环节') +
      metaLine(metas, 'draft 只标注、不画成结论');
    setView('route');
    if (state.routeMap) {
      state.routeMap.showGroup(key, routeId);
      updateRouteHeadMeta(state.routeMap.activeMeta(), state.routeMap.currentMetas());
    }
    syncMapButtons();
  }

  function openProductRoute(productId, routeId, fromDetail) {
    var product = Data.product(productId);
    if (!product) { toast('未找到产品：' + productId); return; }
    var metas = Data.routesForProduct(productId).filter(function (m) { return m.admission.visible; });
    if (!metas.length) { toast('该产品暂无可展示的准入路线'); return; }
    var cat = categoryOf(product);
    var active = null;
    for (var i = 0; i < metas.length; i += 1) {
      if (metas[i].route.routeId === routeId) { active = metas[i]; break; }
    }
    state.currentNavKey = null;
    state.routeReturnDetail = fromDetail ? state.selectedId : null;
    closeDetail(false);
    refs.routeKicker.textContent = 'ROUTE MAP · ' + cat.en;
    refs.routeTitle.textContent = product.name + ' · 工艺路线';
    refs.routeLede.textContent = (active && active.route.summary) || product.definition || '';
    refs.routeHeadMeta.innerHTML = badgeHtml(aggregatePresentation(metas), '含待核验环节') +
      metaLine(metas, 'draft 只标注、不画成结论');
    setView('route');
    if (state.routeMap) {
      state.routeMap.showProduct(productId, routeId);
      updateRouteHeadMeta(state.routeMap.activeMeta(), state.routeMap.currentMetas());
    }
    syncMapButtons();
  }

  function openRouteSpec(spec) {
    if (!spec) return;
    var parts = String(spec).split(':');
    if (parts[0] === 'group') {
      openGroup(parts[1], parts[2] || null, true);
    } else if (parts[0] === 'product') {
      openProductRoute(parts[1], parts[2] || null, true);
    }
  }

  function backToHall() {
    var detailId = state.routeReturnDetail;
    state.currentNavKey = null;
    setView('hall');
    if (detailId) {
      openDetail(detailId, { keepScroll: false });
    } else {
      state.selectedId = null;
      setActiveCard(null);
      if (state.hall) state.hall.setSelected(null);
    }
    state.routeReturnDetail = null;
  }

  function syncMapButtons() {
    if (!refs.btnExpandAll) return;
    refs.btnExpandAll.classList.remove('is-on');
    refs.btnMainChain.classList.remove('is-on');
  }

  /* ---------- 导航 / 事件 ---------- */

  function bindEvents() {
    document.addEventListener('click', function (ev) {
      var nav = ev.target.closest('[data-nav]');
      if (nav) {
        ev.preventDefault();
        var key = nav.getAttribute('data-nav');
        if (key === 'hall') {
          state.routeReturnDetail = null;
          if (state.view === 'route') setView('hall');
          closeDetail(true);
        } else {
          openGroup(key, null, false);
        }
        return;
      }

      var card = ev.target.closest('[data-exhibit]');
      if (card) {
        closeDetailOverlayIfRoute();
        openDetail(card.getAttribute('data-exhibit'));
        return;
      }

      var routeBtn = ev.target.closest('[data-open-route]');
      if (routeBtn) {
        ev.preventDefault();
        openRouteSpec(routeBtn.getAttribute('data-open-route'));
        return;
      }

      var action = ev.target.closest('[data-detail-action]');
      if (action) {
        if (action.getAttribute('data-detail-action') === 'reset-view' && state.hall) {
          state.hall.resetCamera();
          if (state.selectedId) state.hall.setSelected(state.selectedId);
        }
        return;
      }

      if (ev.target === refs.detailClose || ev.target.closest('#detailClose')) {
        closeDetail(false);
      }
    });

    if (refs.detail) {
      refs.detail.addEventListener('click', function (ev) {
        if (ev.target.closest('#detailClose')) {
          ev.stopPropagation();
          closeDetail(false);
        }
      });
    }

    if (refs.backToHall) refs.backToHall.addEventListener('click', backToHall);

    document.addEventListener('mouseover', function (ev) {
      var card = ev.target.closest('[data-exhibit]');
      if (card && state.hall && state.hall.setHovered) {
        state.hall.setHovered(card.getAttribute('data-exhibit'));
      }
    });
    document.addEventListener('mouseout', function (ev) {
      var card = ev.target.closest('[data-exhibit]');
      if (card && state.hall && state.hall.setHovered && !refs.hallView.contains(ev.relatedTarget)) {
        state.hall.setHovered(null);
      }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (state.view === 'route') {
        backToHall();
      } else if (state.detailOpen) {
        closeDetail(false);
      } else if (state.selectedId) {
        closeDetail(true);
      }
    });

    if (refs.btnExpandAll) {
      refs.btnExpandAll.addEventListener('click', function () {
        if (state.routeMap) state.routeMap.expandAll();
        refs.btnExpandAll.classList.add('is-on');
        refs.btnMainChain.classList.remove('is-on');
      });
    }
    if (refs.btnMainChain) {
      refs.btnMainChain.addEventListener('click', function () {
        if (state.routeMap) state.routeMap.collapseAll();
        refs.btnMainChain.classList.add('is-on');
        refs.btnExpandAll.classList.remove('is-on');
      });
    }
    if (refs.btnResetMap) {
      refs.btnResetMap.addEventListener('click', function () {
        if (state.routeMap) state.routeMap.reset();
        syncMapButtons();
        refs.btnResetMap.classList.add('is-on');
        setTimeout(function () { refs.btnResetMap.classList.remove('is-on'); }, 500);
      });
    }
  }

  function closeDetailOverlayIfRoute() {
    if (state.view === 'route') setView('hall');
  }

  function initHall() {
    if (!global.THREE) throw new Error('Three.js 未加载');
    if (!global.AtlasHall) throw new Error('AtlasHall 未加载');
    state.hall = new global.AtlasHall({
      container: refs.scene,
      data: Data,
      onSelect: function (id) {
        if (id) {
          openDetail(id);
        } else {
          closeDetail(true);
        }
      },
      onHover: function (id) {
        if (!refs.indexTrack) return;
        Array.prototype.forEach.call(refs.indexTrack.querySelectorAll('.exhibit-card'), function (card) {
          card.classList.toggle('is-hover', card.getAttribute('data-exhibit') === id);
        });
      }
    });
  }

  function initRouteMap() {
    if (!global.AtlasRouteMap) throw new Error('AtlasRouteMap 未加载');
    state.routeMap = new global.AtlasRouteMap({
      mount: refs.routeMapMount,
      data: Data,
      onRouteChange: function (activeMeta, metas) {
        updateRouteHeadMeta(activeMeta, metas);
        syncMapButtons();
      }
    });
  }

  function applyDeepLink() {
    var params = new URLSearchParams(global.location.search);
    var view = params.get('view');
    var product = params.get('product');
    if (view === 'gasoline' || view === 'propylene' || view === 'fiber') {
      openGroup(view, params.get('route'), false);
      return;
    }
    if (product) {
      var detail = Data.productDetail(product);
      if (detail) openDetail(product);
    }
  }

  function fatal(message) {
    if (refs.sceneFallback) {
      refs.sceneFallback.hidden = false;
      refs.sceneFallback.innerHTML = '<strong>原型初始化失败</strong><p>' + esc(message) + '</p>';
    }
    console.error('[Atlas]', message);
  }

  function init() {
    appEl = $('app');
    refs = {
      hallView: $('hallView'),
      scene: $('scene'),
      sceneFallback: $('sceneFallback'),
      sceneHint: $('sceneHint'),
      indexTrack: $('indexTrack'),
      detail: $('detail'),
      detailScroll: $('detailScroll'),
      detailClose: $('detailClose'),
      detailNo: $('detailNo'),
      detailCat: $('detailCat'),
      detailName: $('detailName'),
      detailEn: $('detailEn'),
      detailSummary: $('detailSummary'),
      detailActions: $('detailActions'),
      detailFacts: $('detailFacts'),
      detailRoutes: $('detailRoutes'),
      detailSources: $('detailSources'),
      detailNote: $('detailNote'),
      routeView: $('routeView'),
      routeKicker: $('routeKicker'),
      routeTitle: $('routeTitle'),
      routeLede: $('routeLede'),
      routeHeadMeta: $('routeHeadMeta'),
      routeMapMount: $('routeMapMount'),
      routeControls: $('routeControls'),
      btnExpandAll: $('btnExpandAll'),
      btnMainChain: $('btnMainChain'),
      btnResetMap: $('btnResetMap'),
      backToHall: $('backToHall'),
      toast: $('toast')
    };
    if (!refs.indexTrack || !refs.hallView) {
      fatal('页面骨架缺失');
      return;
    }
    if (!Data) {
      fatal('产品谱系数据未加载；请通过项目 dev server 打开，而不是直接用 file:// 打开。');
      return;
    }

    renderIndex();
    bindEvents();

    try {
      initHall();
    } catch (err) {
      console.error(err);
      fatal('三维展厅未能初始化（' + (err && err.message ? err.message : err) + '）。展品目录与路线仍可查看。');
      if (refs.sceneHint) refs.sceneHint.hidden = true;
    }

    try {
      initRouteMap();
    } catch (err) {
      console.error(err);
      if (refs.routeMapMount) refs.routeMapMount.innerHTML = '<div class="rm-empty">路线图组件未能初始化：' + esc(err && err.message ? err.message : err) + '</div>';
    }

    /* 只读诊断入口，供隔离原型自测与截图脚本核对，不参与生产。 */
    global.__atlasRouteMap = state.routeMap;
    global.__atlasState = state;

    applyDeepLink();

    /* 只读诊断：不参与渲染，可在控制台核对场景开销。 */
    if (state.hall) {
      setTimeout(function () {
        try { console.info('[Atlas] renderer stats', state.hall.stats()); } catch (err) { /* ignore */ }
      }, 1200);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
