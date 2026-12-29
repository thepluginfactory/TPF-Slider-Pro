/**
 * CR522: an info overlay left open when the visitor navigates away must not
 * stop autoplay from ever resuming.
 *
 * Loads the real assets/js/slider-pro.js in a node vm sandbox with a small
 * jQuery/DOM stub (no npm packages needed):
 *   node tests/test-slider-pro-info-nav.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'slider-pro.js'), 'utf8');

// ---- minimal DOM ---------------------------------------------------------
function El(tag, classes, attrs) {
    this.tag = tag;
    this.classes = new Set(classes || []);
    this.attrs = attrs || {};
    this.store = {};
    this.children = [];
    this.parent = null;
    this.handlers = [];
    this.offsetHeight = 0;
}
El.prototype.add = function (child) { child.parent = this; this.children.push(child); return this; };
El.prototype.descendants = function () {
    let out = [];
    this.children.forEach((c) => { out.push(c); out = out.concat(c.descendants()); });
    return out;
};

function matchesOne(el, sel) {
    if (!el || !el.classes) return false;
    let rest = sel.trim();
    const tag = rest.match(/^[a-z]+/);
    if (tag) { if (el.tag !== tag[0]) return false; rest = rest.slice(tag[0].length); }
    while (rest.length) {
        let m;
        if ((m = rest.match(/^\.([\w-]+)/))) {
            if (!el.classes.has(m[1])) return false;
        } else if ((m = rest.match(/^:not\(([^)]*)\)/))) {
            if (matchesOne(el, m[1])) return false;
        } else if ((m = rest.match(/^\[([\w-]+)="([^"]*)"\]/))) {
            if (el.attrs[m[1]] !== m[2]) return false;
        } else {
            throw new Error('stub cannot parse selector: ' + sel);
        }
        rest = rest.slice(m[0].length);
    }
    return true;
}
function matches(el, sel) { return sel.split(',').some((s) => matchesOne(el, s)); }

// ---- minimal jQuery ------------------------------------------------------
function makeJQuery(root, documentNode) {
    function J(els) {
        this.els = els.filter(Boolean);
        this.length = this.els.length;
        this.els.forEach((e, i) => { this[i] = e; });
    }
    const each = (j, fn) => { j.els.forEach(fn); return j; };
    J.prototype = {
        find(sel) {
            const out = [];
            this.els.forEach((e) => e.descendants().forEach((d) => {
                if (matches(d, sel) && out.indexOf(d) < 0) out.push(d);
            }));
            return new J(out);
        },
        each(fn) { this.els.forEach((e, i) => fn.call(e, i, e)); return this; },
        eq(i) { return new J([this.els[i]]); },
        first() { return this.eq(0); },
        closest(sel) {
            return new J(this.els.map((e) => {
                for (let n = e; n; n = n.parent) if (matches(n, sel)) return n;
                return null;
            }));
        },
        data(key, val) {
            const e = this.els[0];
            if (arguments.length === 2) { each(this, (x) => { x.store[key] = val; }); return this; }
            if (!e) return undefined;
            if (key in e.store) return e.store[key];
            const raw = e.attrs['data-' + key];
            if (raw === undefined) return undefined;
            if (raw === 'true') return true;
            if (raw === 'false') return false;
            return /^-?\d+$/.test(raw) ? Number(raw) : raw;
        },
        attr(k, v) {
            if (arguments.length === 2) return each(this, (x) => { x.attrs[k] = v; });
            return this.els[0] ? this.els[0].attrs[k] : undefined;
        },
        addClass(c) { return each(this, (x) => c.split(/\s+/).filter(Boolean).forEach((k) => x.classes.add(k))); },
        removeClass(c) { return each(this, (x) => c.split(/\s+/).filter(Boolean).forEach((k) => x.classes.delete(k))); },
        hasClass(c) { return this.els.some((x) => x.classes.has(c)); },
        toggleClass(c) {
            return each(this, (x) => { if (x.classes.has(c)) x.classes.delete(c); else x.classes.add(c); });
        },
        css() { return this; },
        appendTo() { return this; },
        remove() {
            return each(this, (x) => { if (x.parent) x.parent.children.splice(x.parent.children.indexOf(x), 1); x.parent = null; });
        },
        on(evt, sel, fn) {
            if (typeof sel === 'function') { fn = sel; sel = null; }
            return each(this, (x) => evt.split(' ').forEach((one) => x.handlers.push({ evt: one, sel, fn })));
        },
        off(evt) { return each(this, (x) => { x.handlers = x.handlers.filter((h) => h.evt !== evt); }); },
        ready(fn) { fn(); return this; },
        trigger(evt, props) {
            return each(this, (target) => {
                let stopped = false;
                const ev = { type: evt, target, preventDefault() {}, stopPropagation() { stopped = true; } };
                Object.assign(ev, props);
                for (let n = target; n && !stopped; n = n.parent) {
                    n.handlers.slice().forEach((h) => {
                        if (h.evt !== evt) return;
                        if (!h.sel) { h.fn.call(n, ev); return; }
                        for (let m = target; m && m !== n; m = m.parent) {
                            if (matches(m, h.sel)) { h.fn.call(m, ev); return; }
                        }
                    });
                }
            });
        },
    };
    function $(arg) {
        if (arg instanceof J) return arg;
        if (arg === documentNode || arg instanceof El) return new J([arg]);
        if (typeof arg === 'string') return new J(root.descendants().filter((d) => matches(d, arg)));
        throw new Error('stub $ cannot handle ' + arg);
    }
    return $;
}

// ---- page + sandbox ------------------------------------------------------
function makePage(attrs, slideCount) {
    const doc = new El('#document');
    const body = new El('body');
    doc.add(body);
    const slider = new El('div', ['tpf-slider'], Object.assign({ 'data-transition': 'coverflow' }, attrs));
    const wrapper = new El('div', ['tpf-slider-wrapper']);
    for (let i = 0; i < slideCount; i++) {
        wrapper.add(new El('div', ['tpf-slide'], { 'data-index': String(i) })
            .add(new El('button', ['tpf-enlarge-btn'], { 'data-image': 'img' + i + '.jpg' }))
            .add(new El('button', ['tpf-info-btn'])));
    }
    const lightbox = new El('div', ['tpf-lightbox'])
        .add(new El('img', ['tpf-lightbox-image']))
        .add(new El('button', ['tpf-lightbox-close']));
    slider.add(wrapper).add(lightbox)
        .add(new El('button', ['tpf-arrow', 'tpf-arrow-prev']))
        .add(new El('button', ['tpf-arrow', 'tpf-arrow-next']));
    body.add(slider);

    const $ = makeJQuery(doc, doc);
    let nextId = 1;
    const sandbox = {
        jQuery: $,
        document: doc,
        window: { innerWidth: 1280 },
        setTimeout: (fn) => { fn(); return 0; },     // run init / animating reset immediately
        setInterval: () => nextId++,                 // autoplay ticks are driven by the test
        clearInterval: () => {},
    };
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: 'slider-pro.js' });
    return { $, slider: $('.tpf-slider') };
}

let failures = 0;
function check(cond, msg) {
    console.log((cond ? 'PASS' : 'FAIL') + ': ' + msg);
    if (!cond) failures++;
}

function slideAt($slider, i) { return $slider.find('.tpf-slide').eq(i); }

// Pause-on-hover on: open info on center slide, click next arrow, leave slider
(function hoverPauseResumesAfterNavigatingAway() {
    const { $, slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    check(!!slider.data('coverflow-autoplay'), 'autoplay running after init');

    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(slideAt(slider, 0).hasClass('tpf-info-active'), 'info overlay opened on center slide');

    slider.find('.tpf-arrow-next').trigger('click');
    check(slider.data('coverflow-index') === 1, 'navigated to slide 1');
    check(slider.find('.tpf-slide.tpf-info-active').length === 0, 'navigation closes the left-behind info overlay');
    check(!slideAt(slider, 0).find('.tpf-info-btn').hasClass('active'), 'info button active state cleared');

    slider.trigger('mouseleave');
    check(!!slider.data('coverflow-autoplay'), 'mouseleave resumes autoplay after navigating away from an open overlay');
})();

// CR572: pause-on-hover on, keyboard only (the pointer never enters the slider)
(function hoverPauseKeyboardOnlyResumes() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(!slider.data('coverflow-autoplay'), 'CR572: opening info by keyboard stops autoplay');
    slider.find('.tpf-arrow-next').trigger('click');
    check(slider.find('.tpf-slide.tpf-info-active').length === 0, 'CR572: keyboard navigation closes the overlay');
    check(!!slider.data('coverflow-autoplay'), 'CR572: autoplay resumes after keyboard navigation away when the pointer is not over the slider');
})();

// CR572: pointer left while the overlay was open, then keyboard navigation (a dot)
(function hoverPausePointerLeftThenKeyboardResumes() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slider.trigger('mouseleave');
    check(!slider.data('coverflow-autoplay'), 'CR572: still paused after the pointer leaves with the overlay open');
    slideAt(slider, 2).trigger('click');
    check(!!slider.data('coverflow-autoplay'), 'CR572: autoplay resumes when navigating away after the pointer has left');
})();

// CR572: pointer still over the slider -> stay paused until mouseleave
(function hoverPauseStillHoveredStaysPaused() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slider.find('.tpf-arrow-next').trigger('click');
    check(!slider.data('coverflow-autoplay'), 'CR572: navigating while hovered keeps autoplay paused (pause-on-hover)');
    slider.trigger('mouseleave');
    check(!!slider.data('coverflow-autoplay'), 'CR572: mouseleave then resumes it');
})();

// Pause-on-hover off: info stops autoplay; navigating away must not leave it dead
(function noHoverPauseResumesAfterNavigatingAway() {
    const { slider } = makePage({ 'data-autoplay': 'true' }, 5);
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(!slider.data('coverflow-autoplay'), 'opening info stops autoplay');
    slideAt(slider, 4).trigger('click');
    check(slider.find('.tpf-slide.tpf-info-active').length === 0, 'navigation closes the overlay (no hover pause)');
    check(!!slider.data('coverflow-autoplay'), 'autoplay resumes once navigation closes the overlay (no hover pause)');
})();

// Unchanged behaviour: overlay open, no navigation -> hover still keeps it paused
(function overlayStillPausesWithoutNavigation() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 3);
    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slider.trigger('mouseleave');
    check(!slider.data('coverflow-autoplay'), 'mouseleave still does not resume while the center overlay is open');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(!!slider.data('coverflow-autoplay'), 'closing the overlay resumes autoplay');
})();

// CR732: closing the lightbox must not restart autoplay while an info overlay is still open
(function lightboxCloseKeepsPausedWhileInfoOpen() {
    const { slider } = makePage({ 'data-autoplay': 'true' }, 5);
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slideAt(slider, 0).find('.tpf-enlarge-btn').trigger('click');
    check(!slider.data('coverflow-autoplay'), 'CR732: lightbox open with info open, autoplay stopped');
    slider.find('.tpf-lightbox-close').trigger('click');
    check(!slider.data('tpf-lightbox-open'), 'CR732: lightbox closed');
    check(!slider.data('coverflow-autoplay'), 'CR732: closing the lightbox keeps autoplay paused while the info overlay is open');
    check(slideAt(slider, 0).hasClass('tpf-info-active'), 'CR732: info overlay still open after lightbox close');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(!!slider.data('coverflow-autoplay'), 'CR732: closing the overlay then resumes autoplay');
})();

// CR732: pause-on-hover on and the pointer is over the slider when the lightbox closes
(function lightboxCloseWhileHoveredStaysPaused() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-enlarge-btn').trigger('click');
    slider.find('.tpf-lightbox-close').trigger('click');
    check(!slider.data('coverflow-autoplay'), 'CR732: closing the lightbox while hovered keeps autoplay paused (pause-on-hover)');
    slider.trigger('mouseleave');
    check(!!slider.data('coverflow-autoplay'), 'CR732: mouseleave then resumes it');
})();

// CR732 unchanged behaviour: lightbox alone, pointer not over the slider -> close resumes
(function lightboxCloseResumesWhenNothingElsePauses() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    slideAt(slider, 0).find('.tpf-enlarge-btn').trigger('click');
    slider.trigger('mouseleave'); // the lightbox covers the slider
    check(!slider.data('coverflow-autoplay'), 'CR732: still paused while the lightbox is open');
    slider.find('.tpf-lightbox-close').trigger('click');
    check(!!slider.data('coverflow-autoplay'), 'CR732: closing the lightbox resumes autoplay when nothing else pauses it');
})();

// CR733: closing info by mouse while still hovered must not resume autoplay (pause-on-hover)
(function infoCloseWhileHoveredStaysPaused() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(!slideAt(slider, 0).hasClass('tpf-info-active'), 'CR733: info overlay closed by its button');
    check(!slider.data('coverflow-autoplay'), 'CR733: closing info while hovered keeps autoplay paused (pause-on-hover)');
    slider.trigger('mouseleave');
    check(!!slider.data('coverflow-autoplay'), 'CR733: mouseleave then resumes it');
})();

// CR733: closing info while the lightbox is still open must not resume autoplay
(function infoCloseWhileLightboxOpenStaysPaused() {
    const { slider } = makePage({ 'data-autoplay': 'true' }, 5);
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slideAt(slider, 0).find('.tpf-enlarge-btn').trigger('click');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click'); // e.g. keyboard focus behind the lightbox
    check(!slider.data('coverflow-autoplay'), 'CR733: closing info while the lightbox is open keeps autoplay paused');
    slider.find('.tpf-lightbox-close').trigger('click');
    check(!!slider.data('coverflow-autoplay'), 'CR733: closing the lightbox then resumes it');
})();

// CR733 unchanged behaviour: pause-on-hover off, closing info resumes at once
(function infoCloseNoHoverPauseResumes() {
    const { slider } = makePage({ 'data-autoplay': 'true' }, 5);
    slider.trigger('mouseenter');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    slideAt(slider, 0).find('.tpf-info-btn').trigger('click');
    check(!!slider.data('coverflow-autoplay'), 'CR733: without pause-on-hover, closing info resumes autoplay');
})();

// CR793: on a touch screen a tap sends an emulated mouseenter and no mouseleave until the next tap outside,
// so a tap must not count as hovering.
const TOUCH = { pointerType: 'touch' }, MOUSE = { pointerType: 'mouse' };
function tap(slider, target) { // the browser's own order for a tap inside the slider
    slider.trigger('pointerenter', TOUCH);
    slider.trigger('pointerdown', TOUCH);
    slider.trigger('mouseenter');
    target.trigger('click');
}
(function touchInfoCloseResumes() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    const info = slideAt(slider, 0).find('.tpf-info-btn');
    tap(slider, info);
    check(!slider.data('coverflow-autoplay'), 'CR793: a tap that opens the info overlay pauses autoplay');
    tap(slider, info);
    check(!!slider.data('coverflow-autoplay'), 'CR793: a tap that closes it resumes autoplay');
})();
(function touchArrowKeepsPlaying() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    tap(slider, slider.find('.tpf-arrow-next'));
    check(!!slider.data('coverflow-autoplay'), 'CR793: a tap on an arrow does not stop autoplay for good');
})();
(function mouseAfterTouchStillPauses() {
    const { slider } = makePage({ 'data-autoplay': 'true', 'data-pause-on-hover': 'true' }, 5);
    tap(slider, slider.find('.tpf-arrow-next'));
    slider.trigger('mouseleave');
    slider.trigger('pointerenter', MOUSE);
    slider.trigger('mouseenter');
    check(!slider.data('coverflow-autoplay'), 'CR793: a real mouse on the same device still pauses on hover');
    slider.trigger('mouseleave');
    check(!!slider.data('coverflow-autoplay'), 'CR793: and resumes when it leaves');
})();

console.log(failures ? failures + ' check(s) FAILED' : 'all checks passed');
process.exit(failures ? 1 : 0);
