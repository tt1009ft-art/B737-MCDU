(function (root) {
  'use strict';
  function mount({ read, change, remote }) {
    const $ = id => document.getElementById(id);
    let selected = null, extra = 0;
    const content = job => job ? [job.title, 'TRAINING ONLY / ' + (job.printerChannel || 'MULTIPORT (SIM)'), ...job.lines, '\n'.repeat(extra)].join('\n') : '';
    function update() {
      const { jobs, controls } = read();
      const current = jobs.find(j => j.status === 'PRINTING') || jobs.findLast(j => j.status === 'COMPLETED');
      const job = jobs.find(j => j.id === selected) || current;
      const visible = job && (selected || job.createdAtUtc == null || controls.cutAt == null || job.createdAtUtc > controls.cutAt);
      $('printer-paper').textContent = visible ? content(job) : '\n'.repeat(extra);
      $('printer-paper').parentElement.classList.toggle('printing', job?.status === 'PRINTING');
      $('printer-lamps').textContent = !controls.power ? 'POWER OFF' : controls.failed ? 'FAIL' : !controls.paper ? 'PAPER EMPTY' : controls.jam ? 'OUTPUT JAM' : job?.status || 'READY';
      const options = jobs.slice().reverse().map(item => new Option(item.title + ' / ' + item.status, item.id));
      $('printer-history').replaceChildren(new Option('LATEST OUTPUT', ''), ...options);
      $('printer-history').value = selected || '';
    }
    $('printer-history').onchange = e => { selected = e.target.value || null; extra = 0; update(); };
    $('printer-feed').onclick = () => { extra++; update(); };
    $('printer-cut').onclick = () => { selected = null; extra = 0; change('cut'); };
    $('printer-reset').onclick = () => change('reset');
    $('printer-test').onclick = () => change('test');
    $('printer-reprint').onclick = () => { const id = selected || read().jobs.findLast(j => j.status === 'COMPLETED')?.id; change('reprint', id); };
    $('remote-event').onclick = () => remote('event');
    $('remote-print').onclick = () => remote('print');
    const currentJob = () => read().jobs.find(j => j.id === selected) || read().jobs.findLast(j => j.status === 'COMPLETED');
    $('printer-download').onclick = () => { const job = currentJob(); if (!root.McduPrinter.exportAllowed(job)) return; const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([content(job)], { type: 'text/plain' })); link.download = 'report-' + job.id + '.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); };
    $('printer-pdf').onclick = () => { if (currentJob()) window.print(); };
    for (const [key, label] of [['power','Printer power'],['paper','Paper installed'],['jam','Output jam'],['failed','Printer fail'],['full','Queue full']]) {
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = read().controls[key]; input.id = 'printer-' + key;
      input.onchange = () => change(key, input.checked); const wrapper = document.createElement('label'); wrapper.append(input, ' ' + label); $('printer-faults').append(wrapper);
    }
    return { update };
  }
  root.McduPrinterPanel = { mount };
})(globalThis);
