/**
 * Node test for assets/js/slider-pro.js (CR344, CR345).
 * Needs jsdom and jquery from npm, outside the plugin, e.g.:
 *   mkdir /tmp/tpf-js && cd /tmp/tpf-js && npm install jsdom jquery@3   (WordPress ships jQuery 3)
 *   NODE_PATH=/tmp/tpf-js/node_modules node tests/test-slider-pro.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const jquerySrc = fs.readFileSync(require.resolve('jquery'), 'utf8');
const proSrc = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'slider-pro.js'), 'utf8');

function slideHtml(i) {
    return '<div class="tpf-slide" data-index="' + i + '">' +
        '<button class="tpf-enlarge-btn" data-image="img' + i + '.jpg"></button>' +
        '<button class="tpf-info-btn"></button>' +
        '</div>';
}

function makePage(attrs) {
    const html = '<!DOCTYPE html><body>' +
        '<div class="tpf-slider" data-transition="coverflow" ' + attrs + '>' +
        '<div class="tpf-slider-wrapper">' + [0, 1, 2].map(slideHtml).join('') + '</div>' +
        '<div class="tpf-lightbox"><img class="tpf-lightbox-image"><button class="tpf-lightbox-close"></button></div>' +
        '</div></body>';
    const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
    dom.window.eval(jquerySrc);
    dom.window.eval(proSrc);
    return dom.window;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(cond, msg) {
    console.log((cond ? 'PASS' : 'FAIL') + ': ' + msg);
    if (!cond) failures++;
}

async function testHoverDoesNotResumeWhileLightboxOpen() {
    const w = makePage('data-autoplay="true" data-pause-on-hover="true" data-autoplay-speed="5000"');
    await wait(150); // let the delayed init run
    const $ = w.jQuery;
    const $slider = $('.tpf-slider');
    check(!!$slider.data('coverflow-autoplay'), 'autoplay running after init');

    $slider.trigger('mouseenter');
    $slider.find('.tpf-enlarge-btn').first().trigger('click');
    check($('body > .tpf-lightbox').hasClass('active'), 'lightbox opened');
    $slider.trigger('mouseleave'); // lightbox covers slider, so mouseleave fires
    check(!$slider.data('coverflow-autoplay'), 'mouseleave does not resume autoplay while lightbox is open');

    $('.tpf-lightbox-close').trigger('click');
    check(!!$slider.data('coverflow-autoplay'), 'closing lightbox resumes autoplay');
    w.close();
}

async function testHoverDoesNotResumeWhileInfoActive() {
    const w = makePage('data-autoplay="true" data-pause-on-hover="true" data-autoplay-speed="5000"');
    await wait(150);
    const $ = w.jQuery;
    const $slider = $('.tpf-slider');

    $slider.trigger('mouseenter');
    $slider.find('.tpf-info-btn').first().trigger('click');
    check($slider.find('.tpf-slide').first().hasClass('tpf-info-active'), 'info overlay shown');
    $slider.trigger('mouseleave');
    check(!$slider.data('coverflow-autoplay'), 'mouseleave does not resume autoplay while info overlay is active');

    $slider.trigger('mouseenter');
    $slider.find('.tpf-info-btn').first().trigger('click');
    $slider.trigger('mouseleave');
    check(!!$slider.data('coverflow-autoplay'), 'mouseleave resumes autoplay once info overlay is closed');
    w.close();
}

async function testNoDoubleInitWhenEventFiresEarly() {
    const w = makePage('');
    const $ = w.jQuery;
    // Dynamic content fires tpf-slider-init before the 100ms delayed init()
    $(w.document).trigger('tpf-slider-init');
    await wait(150);
    const $slider = $('.tpf-slider');
    $slider.find('.tpf-info-btn').first().trigger('click');
    check($slider.find('.tpf-slide').first().hasClass('tpf-info-active'),
        'one click on info button shows overlay (handler bound once)');
    w.close();
}

(async function () {
    await testHoverDoesNotResumeWhileLightboxOpen();
    await testHoverDoesNotResumeWhileInfoActive();
    await testNoDoubleInitWhenEventFiresEarly();
    process.exit(failures ? 1 : 0);
})();
