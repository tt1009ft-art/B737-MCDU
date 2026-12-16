(function (root) {
  'use strict';
  function mount({ read, change, remote }) {
    const $ = id => document.getElementById(id);
    let selected = null, extra = 0;
    const content = job => job ? [job.title, 'TRAINING ONLY / ' + (job.printerChannel || 'MULTIPORT (SIM)'), ...job.lines, '\n'.repeat(extra)].join('\n') : '';
    function visibleJob({ jobs, controls }) {
      const selectedJob = jobs.find(j => j.id === selected);
      if (selectedJob) return selectedJob;
      selected = null;
      const current = jobs.find(j => j.status === 'PRINTING') || jobs.findLast(j => j.status === 'COMPLETED');
      // cutAt and createdAtUtc use the simulator clock. Completion may use
      // the wall clock, so do not compare it to cutAt.
      const createdAt = current?.createdAtUtc;
      return current && (createdAt == null || controls.cutAt == null || createdAt > controls.cutAt) ? current : null;
    }
    const currentJob = () => visibleJob(read());
    const mayExport = job => root.McduPrinter.exportAllowed(job) && job.status === 'COMPLETED';
    function update() {
      const { jobs, controls } = read();
      const job = visibleJob({ jobs, controls });
      $('printer-paper').textContent = job ? content(job) : '\n'.repeat(extra);
      $('printer-paper').parentElement.classList.toggle('printing', job?.status === 'PRINTING');
      $('printer-lamps').textContent = !controls.power ? 'POWER OFF' : controls.failed ? 'FAIL' : !controls.paper ? 'PAPER EMPTY' : controls.jam ? 'OUTPUT JAM' : job?.status || 'READY';
      const options = jobs.slice().reverse().map(item => new Option(item.title + ' / ' + item.status, item.id));
      $('printer-history').replaceChildren(new Option('LATEST OUTPUT', ''), ...options);
      $('printer-history').value = selected || '';
      $('printer-download').disabled = !mayExport(job);
      $('printer-pdf').disabled = !mayExport(job);
      $('printer-reprint').disabled = !mayExport(job);
      $('printer-paper').dataset.exportAllowed = String(mayExport(job));
    }
    $('printer-history').onchange = e => { selected = e.target.value || null; extra = 0; update(); };
    $('printer-feed').onclick = () => { extra++; update(); };
    $('printer-cut').onclick = () => { selected = null; extra = 0; change('cut'); };
    $('printer-reset').onclick = () => change('reset');
    $('printer-test').onclick = () => change('test');
    $('printer-reprint').onclick = () => { const job = currentJob(); if (mayExport(job)) change('reprint', job.id); };
    $('remote-event').onclick = () => remote('event');
    $('remote-print').onclick = () => remote('print');
    $('printer-download').onclick = () => { const job = currentJob(); if (!mayExport(job)) return; const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([content(job)], { type: 'text/plain' })); link.download = 'report-' + job.id + '.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); };
    $('printer-pdf').onclick = () => { if (mayExport(currentJob())) window.print(); };
    // Refresh the same policy immediately before browser-initiated print, too.
    root.addEventListener('beforeprint', update);
    for (const [key, label] of [['power','Printer power'],['paper','Paper installed'],['jam','Output jam'],['failed','Printer fail'],['full','Queue full']]) {
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = read().controls[key]; input.id = key === 'paper' ? 'printer-paper-installed' : 'printer-' + key;
      input.onchange = () => change(key, input.checked); const wrapper = document.createElement('label'); wrapper.append(input, ' ' + label); $('printer-faults').append(wrapper);
    }
    return { update };
  }
  root.McduPrinterPanel = { mount };
})(globalThis);
