function paintWeather(svg, w) {
  const c = w.code,
    night = w.isDay === false,
    clear = c === 0,
    cloud = c >= 1 && c <= 3,
    fog = c === 45 || c === 48,
    snow = (c >= 71 && c <= 77) || c === 85 || c === 86,
    rain = (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
  const defs = draw(svg, 'defs', {}),
    id = 'sky-' + ++weatherSceneId;
  const grad = draw(defs, 'linearGradient', {
    id,
    x1: '0%',
    y1: '0%',
    x2: '0%',
    y2: '100%',
  });
  draw(grad, 'stop', {
    offset: '0%',
    'stop-color': night ? '#172641' : clear ? '#477fa8' : '#53677e',
  });
  draw(grad, 'stop', {
    offset: '100%',
    'stop-color': night ? '#111a2b' : '#303e50',
  });
  draw(svg, 'rect', {
    width: 340,
    height: 172,
    rx: 10,
    fill: 'url(#' + id + ')',
  });
  if (clear || c === 1 || c === 2) {
    if (night) {
      draw(svg, 'path', {
        d: 'M225 9 A16 16 0 1 0 241 33 A15 15 0 0 1 225 9',
        fill: '#c6d9fc',
      });
      for (let i = 0; i < 16; i++)
        draw(svg, 'circle', {
          cx: (i * 83) % 340,
          cy: (i * 29) % 85,
          r: i % 3 === 0 ? 1.4 : 0.7,
          fill: '#dbe7ff',
          opacity: 0.65,
        });
    } else draw(svg, 'circle', {cx: 223, cy: 25, r: 14, fill: '#ffe2a1'});
  }
  if (cloud || fog || snow || rain) {
    const g = draw(svg, 'g', {
      class: 'weather-cloud',
      fill: '#b9c9dc',
      opacity: 0.22,
    });
    draw(g, 'path', {
      d: 'M-25 43Q-5 24 18 32Q31 4 58 22Q83 13 96 37Q123 35 135 57H-25Z M177 25Q193 7 211 18Q233 -6 261 18Q287 11 301 29Q330 21 355 44V53H177Z',
    });
  }
  if (c >= 95)
    draw(svg, 'path', {
      d: 'M92 25 L78 48 H89 L83 65 L105 40 H94 L101 25 Z',
      fill: '#ffe59a',
    });
  if (fog)
    for (let y = 35; y < 145; y += 28)
      draw(svg, 'path', {
        d: 'M0 ' + y + ' H340',
        stroke: '#dbe2ea',
        opacity: 0.15,
        'stroke-width': 12,
      });
  if (snow || rain) {
    const g = draw(svg, 'g', {
      class: snow ? 'weather-snow' : 'weather-rain',
      opacity: 0.45,
    });
    for (let i = 0; i < 34; i++) {
      const x = (i * 79) % 340,
        y = ((i * 43) % 220) - 30;
      if (snow)
        draw(g, 'circle', {
          cx: x,
          cy: y,
          r: 1 + (i % 3) * 0.45,
          fill: '#dbeaff',
        });
      else
        draw(g, 'line', {
          x1: x,
          y1: y,
          x2: x - 5,
          y2: y + 16,
          stroke: '#b3d5fa',
          'stroke-width': 1.2,
        });
    }
  }
  draw(svg, 'rect', {
    width: 340,
    height: 172,
    rx: 10,
    fill: '#111827',
    opacity: 0.12,
  });
}

let weatherSceneId = 0;
