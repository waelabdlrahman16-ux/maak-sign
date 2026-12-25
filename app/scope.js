(function(){
  'use strict';
  const NOTE = 'Unavailable for this visit';
  function hide(el){ if (el && el.style.display !== 'none'){ el.style.display = 'none'; el.setAttribute('aria-hidden', 'true'); } }
  function apply(){
    document.querySelectorAll('[data-a="person"], [data-a="confirmact"], [data-v^="hospital"]').forEach(hide);
    document.querySelectorAll('[data-a="choose"]').forEach(el => { if (/^\s*Clinic visit\s*$/.test(el.textContent || '')) hide(el); });
    const scr = document.querySelector('#scr');
    if (scr && scr.dataset.screen === 'callask' && !scr.querySelector('.stg-note')){
      const n = document.createElement('div'); n.className = 'stg-note'; n.setAttribute('role', 'note');
      n.style.cssText = 'margin:12px 0;padding:10px 12px;border-radius:12px;background:#FCE9DA;font:500 15px/1.35 system-ui';
      n.textContent = NOTE + ': a live sign interpreter. Ask the staff to write, or use the pictures.';
      (scr.querySelector('.card') || scr).appendChild(n);
    }
  }
  new MutationObserver(apply).observe(document.documentElement, {childList:true, subtree:true});
  document.addEventListener('DOMContentLoaded', apply); apply();
})();
