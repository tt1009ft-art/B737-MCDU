(function () {
  'use strict';

  function mount({ read, apply, setGps, locate, pause, rate, reset, data, land }) {
    const el = id => document.getElementById(id);
    const map = el('world-map');
    const context = map.getContext('2d');
    const width = map.width;
    const height = map.height;
    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const surface = layer.getContext('2d');
    const project = (lat, lon) => [(lon + 180) / 360 * width, (90 - lat) / 180 * height];

    surface.fillStyle = '#13242d';
    surface.fillRect(0, 0, width, height);
    surface.fillStyle = '#546959';
    for (const polygon of land) {
      surface.beginPath();
      for (const ring of polygon) {
        for (let i = 0; i < ring.length; i++) {
          const [lon, lat] = ring[i];
          const [x, y] = project(lat, lon);
          if (i === 0) surface.moveTo(x, y);
          else surface.lineTo(x, y);
        }
        surface.closePath();
      }
      surface.fill('evenodd');
    }
    surface.strokeStyle = '#9cb2b24d';
    surface.beginPath();
    for (let lon = -150; lon <= 150; lon += 30) {
      const [x] = project(0, lon);
      surface.moveTo(x, 0);
      surface.lineTo(x, height);
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const [, y] = project(lat, 0);
      surface.moveTo(0, y);
      surface.lineTo(width, y);
    }
    surface.stroke();

    const form = el('sim-form');
    const fields = Object.fromEntries(Object.entries(window.McduFlight.limits).map(([name, [min, max]]) => {
      const input = form.elements.namedItem(name);
      input.min = min;
      input.max = max;
      return [name, input];
    }));
    const gps = el('sim-gps');
    const feedback = el('sim-feedback');
    const status = el('sim-position');
    let coordinateEdited = false;

    let displayRoutes = {};
    function trace(points, color, dash) {
      if (!points) return;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.setLineDash(dash);
      context.beginPath();
      let previous = null;
      for (const point of points) {
        const current = point && project(point.lat, point.lon);
        if (current && previous) {
          const [x, y] = current;
          const [priorX, priorY] = previous;
          const adjustment = x - priorX > width / 2 ? -width : priorX - x > width / 2 ? width : 0;
          for (const wrap of [-width, 0, width]) {
            context.moveTo(priorX + wrap, priorY);
            context.lineTo(x + wrap + adjustment, y);
          }
        }
        previous = current;
      }
      context.stroke();
      context.setLineDash([]);
    }

    function refresh(snapshot = read()) {
      const { lat, lon, alt, heading, speed, track, verticalSpeed } = snapshot.position;
      gps.checked = snapshot.gpsEnabled;
      status.textContent = `${lat.toFixed(4)}°, ${lon.toFixed(4)}° · ${Math.round(alt)} ft · ${heading.toFixed(1)}°T · ${speed} kt · IRS ${snapshot.irsStatus} · FMC ${snapshot.source} · TRK ${track.toFixed(1)}°T · VS ${verticalSpeed} ft/min · ${new Date(snapshot.simTime).toISOString().slice(11, 19)}Z`;
      el('sim-pause').textContent = snapshot.paused ? 'RESUME' : 'PAUSE';
      el('sim-rate').value = String(snapshot.rate);
      context.drawImage(layer, 0, 0);
      if (snapshot.displayRoutes) displayRoutes = snapshot.displayRoutes;
      trace(displayRoutes.original, '#e2edef', []);
      trace(displayRoutes.pending, '#ffbd55', [8, 5]);
      trace(displayRoutes.active, '#f16ad6', []);
      trace(displayRoutes.hold, '#ffcf83', []);
      for (const overlay of displayRoutes.fixes || []) {
        trace(overlay.points, '#81e9f7', [5, 3]);
        if (overlay.name) {
          const [x, y] = project(overlay.points[0].lat, overlay.points[0].lon);
          context.fillStyle = '#81e9f7';
          context.font = 'bold 13px sans-serif';
          context.fillRect(x - 2, y - 2, 5, 5);
          context.fillText(overlay.name, x + 6, y - 6);
        }
      }
      el('nav-display-key').hidden = !displayRoutes.original?.some(Boolean) && !displayRoutes.fixes?.length;
      map.dataset.fixes = String(displayRoutes.fixes?.filter(item => item.name).length || 0);
      map.dataset.holding = displayRoutes.hold ? 'active' : 'none';
      map.dataset.offset = displayRoutes.active ? 'active' : displayRoutes.pending ? 'pending' : 'none';
      const [x, y] = project(lat, lon);
      context.fillStyle = '#ffdc67';
      for (const center of [x - width, x, x + width]) {
        context.beginPath();
        context.arc(center, y, 8, 0, Math.PI * 2);
        context.fill();
      }
      if (coordinateEdited && fields.lat.validity.valid && fields.lon.validity.valid) {
        const [sx, sy] = project(fields.lat.valueAsNumber, fields.lon.valueAsNumber);
        context.strokeStyle = '#f3ffff';
        context.lineWidth = 3;
        context.strokeRect(sx - 7, sy - 7, 14, 14);
      }
    }

    function sync() {
      const snapshot = read();
      for (const [name, input] of Object.entries(fields)) {
        input.value = name === 'track' && snapshot.autoTrack ? '' : snapshot.position[name];
      }
      coordinateEdited = false;
      refresh(snapshot);
    }

    function stage(lat, lon, message) {
      fields.lat.value = lat.toFixed(5);
      fields.lon.value = lon.toFixed(5);
      coordinateEdited = true;
      refresh();
      feedback.textContent = message;
    }

    map.addEventListener('click', event => {
      const rect = map.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      stage(90 - y * 180, x * 360 - 180, 'Map position selected. Press APPLY to set it.');
    });
    el('sim-locate').addEventListener('click', () => {
      const code = el('sim-airport').value.trim().toUpperCase();
      const runway = el('sim-runway').value.trim().toUpperCase();
      const location = locate(code, runway);
      if (!location) {
        feedback.textContent = 'Airport or runway threshold unavailable.';
        return;
      }
      if (Number.isFinite(location.alt)) fields.alt.value = location.alt;
      if (Number.isFinite(location.track)) {
        fields.track.value = location.track;
        fields.heading.value = location.track;
      }
      stage(location.lat, location.lon, 'Database position selected. Press APPLY to set it.');
    });
    el('sim-pause').addEventListener('click', pause);
    el('sim-rate').addEventListener('change', event => rate(Number(event.target.value)));
    el('sim-reset-time').addEventListener('click', () => { reset(); sync(); });
    for (const input of [fields.lat, fields.lon]) {
      input.addEventListener('input', () => {
        coordinateEdited = true;
        refresh();
      });
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(Object.entries(fields).map(([name, input]) => [name, input.value === '' && name === 'track' ? null : input.valueAsNumber]));
      if (!apply(values, coordinateEdited)) {
        feedback.textContent = 'Check the aircraft settings.';
        return;
      }
      sync();
      feedback.textContent = 'Aircraft settings applied.';
    });
    el('sim-copy').addEventListener('click', () => {
      sync();
      feedback.textContent = 'Current position copied into the fields.';
    });
    gps.addEventListener('change', () => setGps(gps.checked));
    el('nav-source').textContent = `OurAirports · ${data.updated} UTC · ${data.airports.toLocaleString()} airports (${data.iataAirports.toLocaleString()} with IATA) · ${data.navaids.toLocaleString()} navaids`;

    const terminal = window.MCDU_TERMINAL_DATA;
    el('terminal-source').textContent =
      `Runways: OurAirports ${terminal.runwaysUpdated} UTC · US ILS/SID/STAR/FIX/AWY: FAA NASR ${terminal.faaEffective}`;

    sync();
    return { refresh, sync };
  }

  window.McduAircraftPanel = { mount };
})();
