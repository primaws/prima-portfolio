/* dc-lite: a tiny runtime for the "Designed For" component outside the design canvas.
   Supports {{ path }} holes in attributes and text, ref, on* events, <sc-for list as> and <sc-if value>. */
(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/;
  var HOLES = /\{\{\s*([^}]+?)\s*\}\}/g;

  function lookup(scope, path) {
    path = path.trim();
    if (path === 'false') return false;
    if (path === 'true') return true;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    var parts = path.split('.'), s = scope;
    while (s && !(parts[0] in s.vars)) s = s.parent;
    var v = s ? s.vars[parts[0]] : undefined;
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function interp(str, scope) {
    var m = str.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
    if (m) return lookup(scope, m[1]);
    return str.replace(HOLES, function (_, p) { var v = lookup(scope, p); return v == null ? '' : String(v); });
  }

  function Block(scope) { this.scope = scope; this.binds = []; this.kids = []; this.refs = []; }
  Block.prototype.update = function () {
    for (var i = 0; i < this.binds.length; i++) this.binds[i]();
    for (var j = 0; j < this.kids.length; j++) this.kids[j].update();
  };
  Block.prototype.release = function () {
    this.refs.forEach(function (r) { var f = lookup(r.scope, r.expr); if (typeof f === 'function') f(null); });
    this.kids.forEach(function (k) { if (k.release) k.release(); });
  };

  function removeBetween(a, b) { while (a.nextSibling && a.nextSibling !== b) a.parentNode.removeChild(a.nextSibling); }

  function ForBlock(src, parent) {
    this.src = src; this.parent = parent; this.items = [];
    this.listExpr = src.getAttribute('list').replace(/^\{\{\s*|\s*\}\}$/g, '');
    this.as = src.getAttribute('as');
    this.start = document.createComment('for'); this.end = document.createComment('/for');
  }
  ForBlock.prototype.update = function () {
    var list = lookup(this.parent.scope, this.listExpr) || [], self = this;
    if (list.length !== this.items.length) {
      this.items.forEach(function (b) { b.release(); });
      removeBetween(this.start, this.end);
      this.items = list.map(function (it) {
        var vars = {}; vars[self.as] = it;
        var b = new Block({ vars: vars, parent: self.parent.scope });
        var frag = document.createDocumentFragment();
        renderChildren(self.src, frag, b);
        b.update();
        self.end.parentNode.insertBefore(frag, self.end);
        return b;
      });
    } else {
      list.forEach(function (it, i) { self.items[i].scope.vars[self.as] = it; self.items[i].update(); });
    }
  };
  ForBlock.prototype.release = function () { this.items.forEach(function (b) { b.release(); }); };

  function IfBlock(src, parent) {
    this.src = src; this.parent = parent; this.inner = null;
    this.expr = src.getAttribute('value').replace(/^\{\{\s*|\s*\}\}$/g, '');
    this.start = document.createComment('if'); this.end = document.createComment('/if');
  }
  IfBlock.prototype.update = function () {
    var on = !!lookup(this.parent.scope, this.expr);
    if (on && !this.inner) {
      var b = new Block({ vars: {}, parent: this.parent.scope }), frag = document.createDocumentFragment();
      renderChildren(this.src, frag, b);
      b.update();
      this.end.parentNode.insertBefore(frag, this.end);
      this.inner = b;
    } else if (!on && this.inner) {
      this.inner.release(); this.inner = null; removeBetween(this.start, this.end);
    } else if (this.inner) this.inner.update();
  };
  IfBlock.prototype.release = function () { if (this.inner) this.inner.release(); };

  function renderChildren(src, dst, block) {
    var kids = src.content instanceof DocumentFragment ? src.content.childNodes : src.childNodes;
    for (var i = 0; i < kids.length; i++) renderNode(kids[i], dst, block);
  }

  function renderNode(n, dst, block) {
    if (n.nodeType === 3) {
      var raw = n.data;
      if (/^\s*$/.test(raw) && raw.indexOf('\n') >= 0) return; /* JSX-style: drop whitespace-only lines */
      if (HOLE.test(raw)) {
        var t = document.createTextNode('');
        block.binds.push(function () { var v = interp(raw, block.scope); t.data = v == null ? '' : String(v); });
        dst.appendChild(t);
      } else dst.appendChild(document.createTextNode(raw));
      return;
    }
    if (n.nodeType !== 1) return;
    var tag = n.localName;
    if (tag === 'sc-for' || tag === 'sc-if') {
      var kb = tag === 'sc-for' ? new ForBlock(n, block) : new IfBlock(n, block);
      dst.appendChild(kb.start); dst.appendChild(kb.end);
      block.kids.push(kb);
      return;
    }
    var el = n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? document.createElementNS(n.namespaceURI, tag) : document.createElement(tag);
    var refExpr = null;
    for (var a = 0; a < n.attributes.length; a++) {
      (function (attr) {
        var name = attr.name, val = attr.value;
        if (name === 'ref') { refExpr = val.replace(/^\{\{\s*|\s*\}\}$/g, ''); return; }
        if (name.indexOf('on') === 0 && HOLE.test(val)) {
          var expr = val.replace(/^\{\{\s*|\s*\}\}$/g, '');
          var ev = name.slice(2);
          if (ev === 'change' && tag === 'input') ev = 'input';
          el.addEventListener(ev, function (e) { var f = lookup(block.scope, expr); if (typeof f === 'function') f(e); });
          return;
        }
        if (HOLE.test(val)) {
          block.binds.push(function () {
            var v = interp(val, block.scope);
            if (name === 'value' && 'value' in el) { if (String(el.value) !== String(v)) el.value = v; return; }
            if (v === false || v == null) el.removeAttribute(name); else el.setAttribute(name, v);
          });
          return;
        }
        if (attr.namespaceURI) el.setAttributeNS(attr.namespaceURI, name, val); else el.setAttribute(name, val);
      })(n.attributes[a]);
    }
    renderChildren(n, el, block);
    dst.appendChild(el);
    if (refExpr) {
      block.refs.push({ scope: block.scope, expr: refExpr });
      var f = lookup(block.scope, refExpr); if (typeof f === 'function') f(el);
    }
  }

  window.DCLogic = function DCLogic(props) { this.props = props || {}; this.state = {}; };
  window.DCLogic.prototype.setState = function (patch) {
    var self = this;
    if (!this.__pending) { this.__pending = { prevState: this.state }; }
    this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch);
    if (!this.__mounted) return;
    if (!this.__queued) {
      this.__queued = true;
      Promise.resolve().then(function () {
        self.__queued = false;
        var prev = self.__pending.prevState; self.__pending = null;
        self.__root.scope.vars = self.renderVals();
        self.__root.update();
        if (self.componentDidUpdate) self.componentDidUpdate(self.props, prev);
      });
    }
  };

  window.dcMount = function (Comp, tpl, host, props) {
    var comp = new Comp(props);
    var root = new Block({ vars: comp.renderVals(), parent: null });
    comp.__root = root;
    var frag = document.createDocumentFragment();
    renderChildren(tpl, frag, root);
    root.update();
    host.appendChild(frag);
    comp.__pending = null;
    comp.__mounted = true;
    if (comp.componentDidMount) comp.componentDidMount();
    return comp;
  };
})();
