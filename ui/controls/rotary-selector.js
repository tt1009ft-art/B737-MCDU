(function (root) {
  'use strict';

  function bind(element, { turn, end, amount = 24 }) {
    let start = null;
    let moved = false;
    element.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      start = { id: event.pointerId, offset: event.clientX - event.clientY };
      moved = false;
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', event => {
      if (start?.id !== event.pointerId) return;
      const position = event.clientX - event.clientY;
      const steps = Math.trunc((position - start.offset) / amount);
      if (!steps) return;
      moved = true;
      start.offset += steps * amount;
      turn(steps);
    });
    element.addEventListener('lostpointercapture', () => { start = null; });
    element.addEventListener('pointercancel', () => { start = null; moved = false; });
    element.onclick = () => {
      if (!moved) turn(1, true);
      moved = false;
    };
    element.onkeydown = event => {
      if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        if (event.key === 'Home' || event.key === 'End') end?.(event.key === 'End');
        else turn(['ArrowUp', 'ArrowRight'].includes(event.key) ? 1 : -1);
      }
    };
    element.addEventListener('wheel', event => {
      if (document.activeElement !== element) return;
      event.preventDefault();
      if (event.deltaY) turn(Math.sign(event.deltaY));
    }, { passive: false });
  }

  function engrave(element, labels, minAngle, maxAngle) {
    labels.forEach((label, index) => {
      const angle = (minAngle + (maxAngle - minAngle) * index / (labels.length - 1)) * Math.PI / 180;
      const mark = document.createElement('span');
      mark.style.setProperty('--mark-x', (50 + 49 * Math.sin(angle)) + '%');
      mark.style.setProperty('--mark-y', (50 - 44 * Math.cos(angle)) + '%');
      mark.textContent = label;
      element.append(mark);
    });
  }

  function position(element, text, angle) {
    element.style.setProperty('--knob-angle', angle + 'deg');
    element.setAttribute('aria-valuetext', String(text));
  }

  root.McduRotary = { bind, engrave, position };
})(globalThis);
