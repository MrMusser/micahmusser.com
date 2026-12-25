/*
 * dc-lite: a tiny template runtime for this site.
 *
 * Each page keeps its markup in <template id="dc-root"> and its logic in a
 * `class Component extends DCLogic` whose renderVals() returns the values the
 * markup uses. The markup understands:
 *   {{a.b}}                       a value, in text or in an attribute
 *   onClick="{{fn}}" (any onX)    an event handler
 *   <sc-for list="{{xs}}" as="x"> repeat the contents for each item
 *   <sc-if value="{{flag}}">      show the contents only when flag is truthy
 * Calling this.setState({...}) re-renders, updating the page in place.
 */
(function () {
  'use strict';

  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;

  function literal(expr) {
    if (expr === 'true') return { ok: true, v: true };
    if (expr === 'false') return { ok: true, v: false };
    if (expr === 'null') return { ok: true, v: null };
    if (/^-?\d+(\.\d+)?$/.test(expr)) return { ok: true, v: Number(expr) };
    if (/^(['"]).*\1$/.test(expr)) return { ok: true, v: expr.slice(1, -1) };
    return { ok: false };
  }

  function lookup(scope, expr) {
    var lit = literal(expr);
    if (lit.ok) return lit.v;
    var parts = expr.split('.');
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }

  // Splits "a {{x}} b" into parts; returns null when there is no hole.
  function compileString(s) {
    if (s.indexOf('{{') < 0) return null;
    var parts = [], last = 0, m;
    HOLE.lastIndex = 0;
    while ((m = HOLE.exec(s))) {
      if (m.index > last) parts.push(s.slice(last, m.index));
      parts.push({ expr: m[1] });
      last = HOLE.lastIndex;
    }
    if (last < s.length) parts.push(s.slice(last));
    return parts;
  }

  function evalString(parts, scope) {
    if (parts.length === 1 && typeof parts[0] !== 'string') {
      var v = lookup(scope, parts[0].expr);
      return v == null ? '' : String(v);
    }
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (typeof p === 'string') out += p;
      else { var x = lookup(scope, p.expr); out += x == null ? '' : String(x); }
    }
    return out;
  }

  function child(scope, name, value) {
    var s = Object.create(scope);
    s[name] = value;
    return s;
  }

  // Mounts the template nodes `tpls` before `ref` in `parent`; returns a block
  // with update(scope) and remove().
  function mountList(tpls, scope, parent, ref) {
    var blocks = [];
    for (var i = 0; i < tpls.length; i++) blocks.push(mountNode(tpls[i], scope, parent, ref));
    return {
      update: function (s) { for (var i = 0; i < blocks.length; i++) blocks[i].update(s); },
      remove: function () { for (var i = 0; i < blocks.length; i++) blocks[i].remove(); }
    };
  }

  function mountNode(tpl, scope, parent, ref) {
    if (tpl.nodeType === 3) {
      var parts = compileString(tpl.nodeValue);
      var t = document.createTextNode(parts ? evalString(parts, scope) : tpl.nodeValue);
      parent.insertBefore(t, ref);
      return {
        update: function (s) { if (parts) { var v = evalString(parts, s); if (t.nodeValue !== v) t.nodeValue = v; } },
        remove: function () { t.remove(); }
      };
    }
    if (tpl.nodeType !== 1) {
      var c = tpl.cloneNode(false);
      parent.insertBefore(c, ref);
      return { update: function () {}, remove: function () { c.remove(); } };
    }
    var tag = tpl.localName;
    if (tag === 'sc-for') return mountFor(tpl, scope, parent, ref);
    if (tag === 'sc-if') return mountIf(tpl, scope, parent, ref);
    return mountElement(tpl, scope, parent, ref);
  }

  function anchor(parent, ref, label) {
    var a = document.createComment(label);
    parent.insertBefore(a, ref);
    return a;
  }

  function mountFor(tpl, scope, parent, ref) {
    var listParts = compileString(tpl.getAttribute('list') || '');
    var expr = listParts && typeof listParts[0] !== 'string' ? listParts[0].expr : '';
    var name = tpl.getAttribute('as') || 'item';
    var kids = Array.prototype.slice.call(tpl.childNodes);
    var end = anchor(parent, ref, 'for');
    var items = [];
    function sync(s) {
      var list = lookup(s, expr) || [];
      for (var i = 0; i < list.length; i++) {
        var cs = child(s, name, list[i]);
        if (i < items.length) items[i].update(cs);
        else items.push(mountList(kids, cs, end.parentNode, end));
      }
      while (items.length > list.length) items.pop().remove();
    }
    sync(scope);
    return { update: sync, remove: function () { items.forEach(function (b) { b.remove(); }); items = []; end.remove(); } };
  }

  function mountIf(tpl, scope, parent, ref) {
    var parts = compileString(tpl.getAttribute('value') || '');
    var expr = parts && typeof parts[0] !== 'string' ? parts[0].expr : 'false';
    var kids = Array.prototype.slice.call(tpl.childNodes);
    var end = anchor(parent, ref, 'if');
    var block = null;
    function sync(s) {
      var on = !!lookup(s, expr);
      if (on && !block) block = mountList(kids, s, end.parentNode, end);
      else if (on) block.update(s);
      else if (!on && block) { block.remove(); block = null; }
    }
    sync(scope);
    return { update: sync, remove: function () { if (block) block.remove(); end.remove(); } };
  }

  function mountElement(tpl, scope, parent, ref) {
    var el = tpl.namespaceURI && tpl.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? document.createElementNS(tpl.namespaceURI, tpl.localName)
      : document.createElement(tpl.localName);
    var current = scope;
    var bindings = [];
    for (var i = 0; i < tpl.attributes.length; i++) {
      var a = tpl.attributes[i];
      var n = a.name;
      if (n.indexOf('hint-') === 0) continue;
      var parts = compileString(a.value);
      if (/^on[a-z]+$/i.test(n) && parts) {
        (function (evName, expr) {
          el.addEventListener(evName, function (ev) {
            var fn = lookup(current, expr);
            if (typeof fn === 'function') fn(ev);
          });
        })(n.slice(2).toLowerCase(), parts[0].expr);
        continue;
      }
      if (parts) {
        bindings.push({ name: n, ns: a.namespaceURI, parts: parts });
        el.setAttribute(n, evalString(parts, scope));
      } else if (a.namespaceURI) {
        el.setAttributeNS(a.namespaceURI, n, a.value);
      } else {
        el.setAttribute(n, a.value);
      }
    }
    parent.insertBefore(el, ref);
    var kids = tpl.localName === 'template' ? [] : Array.prototype.slice.call(tpl.childNodes);
    var inner = mountList(kids, scope, el, null);
    return {
      update: function (s) {
        current = s;
        for (var i = 0; i < bindings.length; i++) {
          var b = bindings[i], v = evalString(b.parts, s);
          if (el.getAttribute(b.name) !== v) el.setAttribute(b.name, v);
        }
        inner.update(s);
      },
      remove: function () { el.remove(); }
    };
  }

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.renderVals = function () { return {}; };

  function mount(Component) {
    var tpl = document.getElementById('dc-root');
    var host = document.getElementById('dc-app');
    var comp = new Component({});
    host.textContent = '';
    var block = mountList(Array.prototype.slice.call(tpl.content.childNodes), comp.renderVals(), host, null);
    var pending = false;
    comp.__schedule = function () {
      if (pending) return;
      pending = true;
      Promise.resolve().then(function () { pending = false; block.update(comp.renderVals()); });
    };
    if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
    return comp;
  }

  window.DCLogic = DCLogic;
  window.DC = { mount: mount };
})();
