(function (root) {
  'use strict';
  const initial = () => ({ power: true, paper: true, jam: false, full: false, failed: false, cutAt: null });
  const channel = source => source === 'BITE' ? 'PORTABLE BITE (SIM)' : 'MULTIPORT (SIM)';
  function enqueue(queue, { source, reportId, title, lines, utc, id, metadata = null }, controls = {}) {
    const copy = lines.map(String);
    const job = { id, source, printerChannel: channel(source), reportId: reportId ?? null, messageId: reportId,
      title, lines: copy, content: copy.join('\n'), createdAtUtc: utc, at: utc, metadata: metadata && JSON.parse(JSON.stringify(metadata)),
      status: controls.failed || controls.full || queue.filter(j => ['QUEUED','PRINTING'].includes(j.status)).length >= 20 ? 'FAILED' : 'QUEUED' };
    queue.push(job);
    return job;
  }
  function tick(queue, at, controls = {}) {
    const job = queue.find(item => item.status === 'PRINTING') || queue.find(item => item.status === 'QUEUED');
    if (!job) return null;
    if (controls.power === false || controls.paper === false || controls.jam || controls.failed) {
      job.status = 'FAILED'; job.failureReason = controls.power === false ? 'POWER OFF' : controls.paper === false ? 'PAPER EMPTY' : controls.jam ? 'OUTPUT JAM' : 'PRINTER FAIL';
    } else if (job.status === 'QUEUED') { job.status = 'PRINTING'; job.started = at; }
    else if (at >= job.started + 1000) { job.status = 'COMPLETED'; job.completedAt = at; }
    else return null;
    return job;
  }
  function exportAllowed(job,now=Date.now()){return !!job&&(job.metadata?.dataType!=='RECORDED_FACTUAL_SUMMARY'||job.metadata.printExportAllowed===true&&Number.isFinite(Date.parse(job.metadata.licenseExpiresAtUtc))&&Date.parse(job.metadata.licenseExpiresAtUtc)>now);}
  function reprint(queue, job, id, utc, controls) {
    if (!exportAllowed(job)) return null;
    return enqueue(queue, { source: job.source || 'ACARS', reportId: job.reportId ?? job.messageId, title: job.title,
      lines: job.lines, utc, id, metadata: job.metadata }, controls);
  }
  const api = { initial, enqueue, tick, reprint, exportAllowed, channel };
  if (typeof module === 'object') module.exports = api; else root.McduPrinter = api;
})(globalThis);
