(function (root) {
  'use strict';

  const nav = root.McduNavigation;
  const geometry = root.McduNdProjection;
  const symbols = root.McduNdSymbols;
  const colors = { white: '#e8eff1', green: '#8bffa6', magenta: '#fd75fc', cyan: '#73e7f8', amber: '#ffc05b', dim: '#567071' };
  const centers = {
    expanded: { x: 300, y: 507, radius: 408 },
    centered: { x: 300, y: 310, radius: 206 }
  };
  const finite = Number.isFinite;
  const angleText = degrees => finite(degrees) ? String(Math.round(nav.normalizeHeading(degrees)) % 360).padStart(3, '0') + '°' : '---';
  const time = utc => finite(utc) ? new Date(utc).toISOString().slice(11, 16) + 'Z' : '----Z';
  const distanceText = distance => finite(distance) ? distance.toFixed(distance < 100 ? 1 : 0) : '---';

  function svg(name, attributes = {}, text) {
    const item = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
    if (text != null) item.textContent = text;
    return item;
  }

  function label(x, y, text, fill = colors.white, anchor = 'start', size = 17, attributes = {}) {
    return svg('text', { x, y, fill, 'text-anchor': anchor, 'font-size': size, ...attributes }, text);
  }

  const line = (a, b, stroke, width = 2) => svg('line', {
    x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke, 'stroke-width': width
  });

  function arc(center, radius, start, end) {
    const first = geometry.polar(radius, start, { ...center, radius }, 0, radius);
    const last = geometry.polar(radius, end, { ...center, radius }, 0, radius);
    return 'M' + first.x + ' ' + first.y + 'A' + radius + ' ' + radius + ' 0 0 1 ' + last.x + ' ' + last.y;
  }

  function shape(parent, path, color, { width = 2, dashed = false } = {}) {
    if (!path) return null;
    const attributes = { d: path, fill: 'none', stroke: color, 'stroke-width': width };
    if (dashed) attributes['stroke-dasharray'] = '8 6';
    const item = svg('path', attributes);
    parent.append(item);
    return item;
  }

  function compass(parent, state, center, expanded) {
    const rose = svg('g', { 'data-layer': 'compass', 'data-reference': state.northReference });
    const rings = svg('g', { 'data-layer': 'range' });
    const plan = state.mode === 'PLAN';
    for (let quarter = 1; quarter <= 4; quarter++) {
      const radius = center.radius * quarter / 4;
      if (expanded && quarter < 4) {
        const y = center.y - radius;
        rings.append(line({ x: center.x - 7, y }, { x: center.x + 7, y }, colors.white, 1.7));
      } else if (expanded) shape(rose, arc(center, radius, -45, 45), colors.white);
      else (quarter === 4 ? rose : rings).append(svg('circle', { cx: center.x, cy: center.y, r: radius,
        fill: 'none', stroke: quarter === 4 ? colors.white : colors.dim, 'stroke-width': quarter === 4 ? 2 : 1 }));
      if (quarter < 4) rings.lastChild.setAttribute('data-nm', state.rangeNm * quarter / 4);
    }
    if (plan) {
      for (const [rotation, cardinal] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
        const point = geometry.polar(state.rangeNm, rotation, { ...center, radius: center.radius + 20 }, 0, state.rangeNm);
        rose.append(label(point.x, point.y + 6, cardinal, colors.white, 'middle', 19));
      }
    } else {
      for (let index = 0; index < 360; index += 5) {
        const offset = nav.normalizeHeading(index - state.orientationDisplay + 180) - 180;
        if (expanded && Math.abs(offset) > 45) continue;
        const major = index % 30 === 0;
        const a = geometry.polar(1, offset, center, 0, 1);
        const b = geometry.polar((center.radius - (major ? 17 : index % 10 === 0 ? 12 : 7)) / center.radius, offset, center, 0, 1);
        const tick = line(a, b, colors.white, major ? 2 : 1.3);
        tick.setAttribute('data-heading-tick', index);
        rose.append(tick);
        if (major) {
          const c = geometry.polar((center.radius + 17) / center.radius, offset, center, 0, 1);
          rose.append(label(c.x, c.y + 6, String(index / 10), colors.white, 'middle', 20));
        }
      }
    }
    rings.append(label(center.x + 10, center.y - center.radius / 2 + 13, String(state.rangeNm / 2), colors.white, 'start', 14,
      { 'data-half-range': state.rangeNm / 2, class: 'nd-backplate' }));
    parent.append(rings, rose);
  }

  function makeSymbol(x, y, icon, color, size = 1, angle = 0) {
    const paths = {
      star: 'M0 -7L1.7 -1.7L7 0L1.7 1.7L0 7L-1.7 1.7L-7 0L-1.7 -1.7Z',
      airport: 'M-5 -5H5V5H-5Z M-7 0H7M0 -7V7',
      station: 'M-5 -3L0 -6L5 -3L5 3L0 6L-5 3Z',
      plane: 'M0 0L-10 23H10Z',
      fix: 'M0 -6L6 0L0 6L-6 0Z',
      intercept: 'M-4 0H4M0 -4V4',
      profile: 'M0 -5L5 0L0 5L-5 0Z',
      heading: 'M-10 0L-5 0L0 7L5 0L10 0',
      currentHeading: 'M-7 0H7L0 10Z',
      adiru: 'M-5 -5L5 5M5 -5L-5 5',
      gps: 'M7 0A7 7 0 1 1 -7 0A7 7 0 1 1 7 0Z',
      bearingOne: 'M0 -10V10M-6 -4L0 -10L6 -4',
      bearingTwo: 'M-3 10V-4M3 10V-4M-6 -4L0 -10L6 -4'
    };
    return svg('path', { d: paths[icon], fill: 'none', stroke: color, 'stroke-width': icon === 'plane' ? 2.4 : 1.7,
      transform: 'translate(' + x + ' ' + y + ') rotate(' + angle + ') scale(' + size + ')' });
  }

  function pathLayer(parent, kind, lines, color, projection, state, style) {
    const group = svg('g', { 'data-layer': kind });
    for (const points of lines) shape(group, geometry.linePath(points, projection, state.rangeNm, state.center), color, style);
    parent.append(group);
    return group;
  }

  function waypointLayer(parent, state, project, offRoute, inside) {
    const markers = svg('g', { 'data-layer': 'waypoints' });
    const visible = point => inside(point) && point.x >= 5 && point.x <= 595 && point.y >= 82 && point.y <= 540;
    const reserved = [];
    function marker(point, text, icon, color, attrs = {}, subtext = []) {
      if (!visible(point)) return;
      const group = svg('g', attrs);
      group.append(makeSymbol(point.x, point.y, icon, color));
      if (!reserved.some(other => Math.abs(other.x - point.x) < 56 && Math.abs(other.y - point.y) < 19)) {
        const left = point.x > 503;
        const x = point.x + (left ? -10 : 10);
        const anchor = left ? 'end' : 'start';
        group.append(label(x, point.y - 6, text, color, anchor, 15, { class: 'nd-backplate' }));
        subtext.filter(Boolean).forEach((content, i) => group.append(label(x, point.y + 9 + 13 * i,
          content, color, anchor, 12, { class: 'nd-backplate' })));
        reserved.push(point);
      }
      markers.append(group);
      return group;
    }

    const id = (kind, index) => state.routeRevision + '/' + kind + '/' + index;
    const annotations = (leg, index) => {
      const { altitude, qualifier } = root.McduPerformance.constraint(leg.constraint ?? '');
      const utc = state.DATA ? state.legTimes?.[index] : null;
      return [altitude === null ? null : altitude + qualifier, finite(utc) ? time(utc) : null];
    };

    function routeMarkers(route, kind) {
      if (!route) return;
      for (const [index, leg] of route.waypoints.entries()) {
        if (!leg.point || kind === 'active' && index === state.activeIndex) continue;
        marker(project(leg.point), leg.name, 'star', kind === 'inactive' ? colors.cyan : colors.white,
          { 'data-leg-id': id({ active: 'ACT', modified: 'MOD', inactive: 'INACTIVE' }[kind], index),
            'data-kind': kind }, kind === 'active' && state.DATA ? annotations(leg, index) : []);
      }
    }

    const next = state.activeRoute?.waypoints[state.activeIndex];
    const activeMarker = next?.point ? marker(project(next.point), next.name, 'star', colors.magenta,
      { 'data-kind': 'active-waypoint', 'data-leg-id': id('ACT', state.activeIndex) }, annotations(next, state.activeIndex)) : null;
    routeMarkers(state.activeRoute, 'active');
    routeMarkers(state.modRoute, 'modified');
    routeMarkers(state.inactiveRoute, 'inactive');
    for (const item of offRoute) marker(project(item), item.name,
      item.kind === 'ARPT' ? 'airport' : item.kind === 'STA' ? 'station' : 'star', colors.cyan,
      { 'data-kind': item.kind });
    if (activeMarker) markers.append(activeMarker);
    if (state.mode === 'PLAN' && state.centeredWaypointId) {
      const point = project(state.center);
      markers.append(svg('circle', { cx: point.x, cy: point.y, r: 13, fill: 'none', stroke: colors.cyan,
        'stroke-width': 1.2, 'data-review-center': state.centeredWaypointId }));
    }
    parent.append(markers);
  }

  function overlays(parent, state, project) {
    pathLayer(parent, 'hold-preview', state.reviewHolds.map(item => item.path), colors.white, project, state, { dashed: true });
    const hold = pathLayer(parent, 'hold-active', [state.holdPath], colors.magenta, project, state, { width: 2.5 });
    if (state.holdStatus) hold.setAttribute('data-status', state.holdStatus);
    pathLayer(parent, 'offset-pending', [state.pendingOffset], colors.white, project, state, { dashed: true });
    pathLayer(parent, 'offset-active', [state.activeOffset], colors.magenta, project, state, { dashed: true });
    for (const [kind, ends] of [['pending', state.pendingOffsetEnds], ['active', state.activeOffsetEnds]]) {
      const group = svg('g', { 'data-layer': 'offset-' + kind + '-endpoints' });
      for (const item of ends || []) {
        const point = project(item.point);
        if (point?.distance <= state.rangeNm) group.append(label(point.x + 8, point.y + 15,
          'OFST ' + item.role + ' ' + item.name, kind === 'active' ? colors.magenta : colors.white, 'start', 13,
          { class: 'nd-backplate' }));
      }
      parent.append(group);
    }
    const fix = pathLayer(parent, 'fix', state.fixes.map(item => item.points), colors.cyan, project, state, { dashed: true });
    for (const item of state.fixes) {
      if (!item.name && !item.mark) continue;
      const point = project(item.points.at(-1));
      if (!point || point.distance > state.rangeNm) continue;
      fix.append(makeSymbol(point.x, point.y, item.name ? 'fix' : 'intercept', colors.cyan));
      if (item.name || item.mark === 'ABM') fix.append(label(point.x + 9, point.y + 15,
        item.name || item.mark, colors.cyan, 'start', 14, { class: 'nd-backplate' }));
    }
    const profile = svg('g', { 'data-layer': 'profile' });
    for (const item of state.profile) {
      if (!item.valid || item.distanceAheadNm < 0 || item.type === 'ALT CONSTRAINT') continue;
      const point = project(item);
      if (!point || point.distance > state.rangeNm) continue;
      const speed = item.type === 'SPD CONSTRAINT';
      const text = item.id === 'STEP' ? 'S/C' : speed ? String(item.speedLimitKt) : item.id;
      const below = speed || item.id === 'E/D';
      profile.append(makeSymbol(point.x, point.y, 'profile', colors.green),
        label(point.x + (below ? -9 : 9), point.y + (below ? 16 : 4), text, colors.green,
          below ? 'end' : 'start', 14, { class: 'nd-backplate' }));
    }
    parent.append(profile);
  }

  function aircraft(parent, state, project, center, expanded) {
    const position = project(state.position);
    if (!position || position.distance > state.rangeNm || state.mode==='PLAN'&&!finite(state.trackTrue)) return;
    const plan = state.mode === 'PLAN';
    const group = svg('g', { 'data-layer': 'aircraft' });
    if (!plan) {
      group.append(line({ x: center.x, y: center.y - 30 }, { x: center.x, y: center.y - center.radius }, colors.white, 1.3));
      const atRose = direction => geometry.polar(1, direction, center, state.orientationTrue, 1);
      for (const [kind, direction, fill] of [['heading', state.headingTrue, colors.white],
        ['selected-heading', state.selectedHeadingTrue, colors.magenta]]) {
        if (!finite(direction) || expanded && Math.abs(nav.normalizeHeading(direction - state.orientationTrue + 180) - 180) > 44) continue;
        const point = atRose(direction);
        const mark = makeSymbol(point.x, point.y, kind === 'heading' ? 'currentHeading' : 'heading', fill, 1.2, direction - state.orientationTrue);
        mark.setAttribute('data-pointer', kind);
        group.append(mark);
      }
      const trend = geometry.trend(state.position, state.trackTrue, state.groundSpeedKt, state.turnRateDegPerSec, state.rangeNm);
      const trendLayer = pathLayer(group, 'trend', trend, colors.white, project, state, { width: 2.5, dashed: true });
      trendLayer.setAttribute('data-segments', trend.length);
    }
    group.append(makeSymbol(position.x, position.y, 'plane', colors.white, 1, plan ? state.trackTrue : 0));
    parent.append(group);
  }

  function positionOverlay(parent, state, project) {
    if (!state.POS || state.mode !== 'MAP') return;
    const group = svg('g', { 'data-layer': 'position' });
    for (const signal of Object.values(state.receipts)) {
      if (signal?.type !== 'VOR' || !signal.valid || !signal.station) continue;
      const { bearing } = nav.course(signal.station, state.position);
      if (!finite(bearing)) continue;
      const end = nav.advance(signal.station, bearing, (signal.rangeNm || 0) + state.rangeNm * 1.1);
      const path = shape(group, geometry.linePath([signal.station, end], project, state.rangeNm, state.center),
        colors.green, { width: 1.3 });
      path?.setAttribute('data-radial', signal.identifier);
    }
    const onside = state.side === 'FO' ? 'R' : 'L';
    for (const { type, side, point } of symbols.positionSymbols(state.channels, onside, project)) {
      if (point.distance > state.rangeNm || point.x < 16 || point.x > 584 || point.y < 82 || point.y > 540) continue;
      const mark = makeSymbol(point.x, point.y, type, colors.white);
      mark.setAttribute('data-sensor', type.toUpperCase() + '-' + side);
      group.append(mark);
    }
    parent.append(group);
  }

  function bearingPointers(parent, state, center, expanded) {
    if (state.mode === 'PLAN') return;
    const group = svg('g', { 'data-layer': 'bearing-pointers' });
    for (const [index, side] of ['L', 'R'].entries()) {
      const type = state['bearing' + side];
      if (type === 'OFF') continue;
      const signal = type === 'ADF' ? state.adf?.[side] : state.receipts[side];
      const x = index ? 580 : 22;
      const align = index ? 'end' : 'start';
      const valid = signal?.type === type && signal.valid && finite(signal.bearingDeg);
      group.append(label(x, 552, type + ' ' + (index + 1), colors.cyan, align, 14),
        label(x, 572, valid ? signal.identifier : 'NO DATA', valid ? colors.white : colors.amber, align, 14));
      if (type === 'VOR' && signal?.type === 'VOR' && finite(signal.frequencyMHz)) {
        const dme = finite(signal.dmeNm) ? ' ' + distanceText(signal.dmeNm) + ' NM' : '';
        group.append(label(x, 591, signal.frequencyMHz.toFixed(2) + dme, colors.white, align, 13));
      }
      if (type === 'ADF' && finite(signal?.frequencyKHz)) {
        group.append(label(x, 591, signal.frequencyKHz + ' kHz', colors.white, align, 13));
      }
      if (!valid || state.mapHidden && state.overlayModes) continue;
      const difference = nav.normalizeHeading(signal.bearingDeg - state.orientationTrue + 180) - 180;
      if (expanded && Math.abs(difference) > 45) continue;
      const point = geometry.polar(0.87, difference, center, 0, 1);
      const pointer = makeSymbol(point.x, point.y, index ? 'bearingTwo' : 'bearingOne', colors.cyan, 1.1, difference);
      pointer.setAttribute('data-bearing-pointer', side);
      group.append(pointer);
    }
    parent.append(group);
  }

  function flightData(parent, state) {
    const group = svg('g', { 'data-layer': 'flight-data' });
    const north = state.northReference === 'MAG' ? 'MAG' : 'TRU';
    const wind = symbols.windData(state);
    group.append(label(22, 29, 'GS ' + symbols.groundSpeed(state.groundSpeedKt), colors.white, 'start', 17, { 'data-speed': 'GS' }),
      label(22, 51, 'TAS ' + symbols.trueAirspeed(state.tasKt), colors.white, 'start', 17, { 'data-speed': 'TAS' }),
      label(22, 76, wind ? angleText(wind.direction) + '/' + wind.speed : '---/--', colors.white, 'start', 15,
        { 'data-wind-readout': 'true' }),
      label(300, 575, state.sourceFmc === 'fmc2' ? 'FMC R' : 'FMC L', colors.green, 'middle', 14, { 'data-fmc-label': 'true' }));
    if (state.mode === 'PLAN') {
      group.append(label(300, 31, 'NORTH UP ' + north, colors.green, 'middle', 17),
        label(300, 594, 'CTR ' + (state.centeredWaypoint || '---'), colors.cyan, 'middle', 14));
    } else {
      const track = finite(state.orientationDisplay) ? angleText(state.orientationDisplay).slice(0, 3) : '---';
      const readout = svg('g', { 'data-track-readout': 'true' });
      readout.append(label(260, 32, ['APP','VOR'].includes(state.mode)?'HDG':'TRK', colors.green, 'end', 17),
        svg('rect', { x: 270, y: 13, width: 60, height: 26, fill: 'none', stroke: colors.white, 'stroke-width': 1.5 }),
        label(300, 32, track, colors.white, 'middle', 19), label(340, 32, north, colors.green, 'start', 17));
      group.append(readout);
    }
    if (wind?.arrow != null) {
      group.append(svg('path', { d: 'M0 -9V9 M-4 -4L0 -9L4 -4', fill: 'none', stroke: colors.white, 'stroke-width': 1.7,
        transform: 'translate(117 70) rotate(' + wind.arrow + ')', 'data-wind-arrow': 'true' }));
    }
    if (!state.mapHidden && state.overlayModes && state.activePrediction) {
      const data = state.activePrediction;
      group.append(label(575, 29, data.id, colors.magenta, 'end', 20, { 'data-active-ident': data.id }),
        label(575, 51, time(data.etaUtc), colors.white, 'end', 16),
        label(575, 71, distanceText(data.distanceNm) + ' NM', colors.white, 'end', 16));
    }
    parent.append(group);
  }

  function annunciations(parent, state) {
    const group = svg('g', { 'data-layer': 'annunciations' });
    const labels = ['STA', 'WPT', 'ARPT', 'DATA', 'POS'].filter(id => state[id]);
    labels.forEach((name, index) => group.append(label(22, 143 + index * 20, name, colors.cyan, 'start', 13)));
    const unsupported = ['WXR', 'TERR', 'TFC'].filter(id => state[id]);
    unsupported.forEach((name, index) => group.append(label(570, 143 + index * 20,
      name + (name === 'WXR' && !state.weatherAllowed ? ' INHIBIT' : ' NO DATA'), colors.amber, 'end', 13)));
    state.alerts.forEach((alert, index) => group.append(label(300, 501 + 19 * index, alert, colors.amber, 'middle', 16,
      { 'data-alert': alert, class: 'nd-backplate' })));
    parent.append(group);
  }

  function verticalScale(parent, state) {
    if (!state.verticalDeviationValid) return;
    const group = svg('g', { 'data-layer': 'vertical-deviation', 'data-deviation-ft': state.verticalDeviationFt });
    for (const y of [254, 278, 302, 326, 350]) {
      group.append(svg('circle', { cx: 560, cy: y, r: 3.2, fill: 'none', stroke: colors.white, 'stroke-width': 1.4 }));
    }
    const deviation = Math.max(-430, Math.min(430, state.verticalDeviationFt));
    const needle = makeSymbol(560, 302 + deviation * 48 / 400, 'fix', colors.magenta, 1.25);
    needle.setAttribute('data-pointer-ft', deviation);
    group.append(needle, label(560, 376, String(Math.min(9999, Math.round(Math.abs(state.verticalDeviationFt)))),
      colors.white, 'middle', 14));
    parent.append(group);
  }

  function radioGuidance(parent, state, center, expanded) {
    if (state.mode !== 'APP' && state.mode !== 'VOR') return;
    const ils = state.mode === 'APP';
    const instrument = state.radioInstrument ?? {};
    const test = state.radioTest;
    const data = test ?? instrument;
    const group = svg('g', { 'data-layer': 'radio-guidance', 'data-signal': data.state || 'NCD' });
    if (test) group.setAttribute('data-radio-test', test.type);
    const y = expanded ? 335 : center.y;
    const type = ils ? 'ILS' : 'VOR';
    const receiver = state.receipts[state.side === 'FO' ? 'R' : 'L'];
    const frequency = receiver?.type === (ils ? 'LOC' : type) && finite(receiver.frequencyMHz)
      ? receiver.frequencyMHz.toFixed(2) : '';
    group.append(label(300, 145, [type, receiver?.type === (ils ? 'LOC' : type) ? receiver.identifier : '', frequency]
      .filter(Boolean).join(' '), colors.white, 'middle', 17));
    if (finite(instrument.courseDeg)) {
      const course = instrument.courseDeg - (state.variationDeg ?? 0);
      group.append(label(300, 168, 'CRS ' + angleText(course), colors.white, 'middle', 15));
      if (!ils) group.append(label(300, y + 78, instrument.toFrom ?? '', colors.white, 'middle', 16));
      const pointer = state.orientationTrue === null ? 0 : instrument.courseDeg - state.orientationTrue;
      if(state.directionValid&&finite(state.orientationTrue))group.append(makeSymbol(300, y, 'bearingOne', colors.white, 1.8, pointer));
    }
    for (const dot of [-2, -1, 0, 1, 2]) {
      group.append(svg('circle', { cx: 300 + dot * 27, cy: y, r: 3.4, fill: 'none', stroke: colors.white }));
      if (ils) group.append(svg('circle', { cx: 515, cy: y + dot * 27, r: 3.4, fill: 'none', stroke: colors.white }));
    }
    if (data.state === 'FAIL') {
      group.append(label(300, y - 50, ils ? 'LOC FAIL' : 'VOR FAIL', colors.amber, 'middle', 16));
      if (ils) group.append(label(515, y - 75, 'G/S FAIL', colors.amber, 'middle', 15));
    } else {
      if (finite(data.lateral)) {
        const x = 300 + data.lateral * 27;
        const needle = ils ? makeSymbol(x, y, 'fix', colors.magenta, 1.4) :
          line({ x, y: y - 33 }, { x, y: y + 33 }, colors.magenta, 2.4);
        needle.setAttribute('data-lateral-dots', data.lateral);
        group.append(needle);
      }
      if (ils && finite(data.vertical)) {
        const needle = makeSymbol(515, y + data.vertical * 27, 'fix', colors.magenta, 1.4);
        needle.setAttribute('data-glideslope-dots', data.vertical);
        group.append(needle);
      }
    }
    parent.append(group);
  }

  function mount(element) {
    let latest = null;
    let visible = false;
    let frame = null;
    const indexes = new WeakMap();
    let queryCache = null;

    function groundObjects(state) {
      const flags = ['STA', 'WPT', 'ARPT'].filter(kind => state[kind] && (kind !== 'WPT' || state.rangeNm <= 40));
      if (!flags.length || !state.catalog) return [];
      if (!indexes.has(state.catalog)) indexes.set(state.catalog, geometry.makeIndex(state.catalog, state.radioDetails));
      const catalog = indexes.get(state.catalog);
      const selectedPoints = [state.activeRoute, state.modRoute, state.inactiveRoute].flatMap(route =>
        route ? [route.origin, route.destination, ...route.waypoints.map(item => item.point)].filter(Boolean) : []);
      const excluded = new Set(selectedPoints.map(geometry.pointKey));
      const manuallyTuned = new Set(Object.values(state.receipts).filter(signal =>
        signal?.tunedBy === 'M' && signal.station).map(signal => geometry.pointKey(signal.station)));
      const key = [state.rangeNm, state.center.lat.toFixed(3), state.center.lon.toFixed(3), flags.join('/'),
        [...manuallyTuned].join(','), selectedPoints.map(geometry.pointKey).join(','),
        state.extraPoints.map(geometry.pointKey).join(',')].join('|');
      if (queryCache?.key === key && queryCache.catalog === catalog) return queryCache.result;
      const result = flags.flatMap(kind => geometry.query(catalog, kind, state.center, state.rangeNm, excluded, state.extraPoints,
        kind === 'STA' ? point => symbols.stationEligible(point, state.rangeNm, manuallyTuned) : undefined));
      queryCache = { key, catalog, result };
      return result;
    }

    function draw(state) {
      const scene = document.createDocumentFragment();
      element.dataset.mode = state.mode;
      element.dataset.displayFormat = state.displayFormat;
      element.dataset.verticalStatus = state.verticalDeviationStatus;
      element.dataset.format = state.mapFormat;
      element.dataset.range = state.rangeNm;
      element.dataset.utc = state.utc;
      element.dataset.source = state.sourceFmc;
      element.dataset.mapStatus = state.mapDataStatus;
      element.dataset.receivedRange = state.receivedMapRangeNm ?? '';
      element.dataset.position = state.position ? state.position.lat + '/' + state.position.lon : '';
      element.dataset.revision = state.routeRevision;
      element.dataset.review = state.centeredWaypointId ?? '';
      if (state.power) {
        const expanded = state.mode !== 'PLAN' && state.mapFormat === 'EXPANDED';
        const center = expanded ? centers.expanded : centers.centered;
        const project = point => geometry.project(point, state.center, center, state.orientationTrue, state.rangeNm);
        const inside = point => point && point.distance <= state.rangeNm && (!expanded ||
          Math.abs(Math.atan2(point.x - center.x, center.y - point.y)) <= 55 * Math.PI / 180);
        if (state.directionValid !== false || state.mode === 'PLAN') compass(scene, state, center, expanded);
        if (!state.mapHidden && state.center && (state.directionValid !== false || state.mode === 'PLAN') && finite(state.orientationTrue)) {
          const clip = svg('clipPath', { id: 'nd-map-clip' });
          if (expanded) clip.append(svg('path', { d: 'M' + center.x + ' ' + center.y +
            arc(center, center.radius, -55, 55).replace(/^M/, 'L') + 'Z' }));
          else clip.append(svg('circle', { cx: center.x, cy: center.y, r: center.radius }));
          scene.append(clip);
          const plot = svg('g', { 'clip-path': 'url(#nd-map-clip)', 'data-layer': 'map' });
          if (state.overlayModes) {
            pathLayer(plot, 'inactive-route', [geometry.routePoints(state.inactiveRoute)], colors.cyan, project,
              state, { dashed: true });
            pathLayer(plot, 'active-route', [geometry.routePoints(state.activeRoute)], colors.magenta, project, state, { width: 3 });
            pathLayer(plot, 'modified-route', [geometry.routePoints(state.modRoute)], colors.white, project, state, { width: 2 });
            overlays(plot, state, project);
          }
          scene.append(plot);
          if (state.overlayModes) waypointLayer(scene, state, project, groundObjects(state), inside);
          positionOverlay(scene, state, project);
          aircraft(scene, state, project, center, expanded);
        }
        radioGuidance(scene, state, center, expanded);
        bearingPointers(scene, state, center, expanded);
        verticalScale(scene, state);
        flightData(scene, state);
        annunciations(scene, state);
      }
      element.replaceChildren(scene);
    }

    function schedule() {
      if (!visible || !latest || frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (visible) draw(latest);
      });
    }

    return {
      publish: state => { latest = state; schedule(); },
      visible: value => {
        visible = value;
        if (!value && frame !== null) {
          cancelAnimationFrame(frame);
          frame = null;
        }
        schedule();
      }
    };
  }

  root.McduNdRenderer = { mount };
})(globalThis);
