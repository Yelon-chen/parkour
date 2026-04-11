const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const distanceLabel = document.getElementById("distance");
const bestLabel = document.getElementById("best");
const statusLabel = document.getElementById("status");

const GROUND_Y = canvas.height - 110;
const CEILING_Y = 84;
const GRAVITY = 1800;
const JUMP_SPEED = 760;
const BASE_SPEED = 350;
const MAX_DT = 1 / 30;

let lastTime = 0;
let worldSpeed = BASE_SPEED;
let distance = 0;
let bestDistance = Number(localStorage.getItem("parkour-best-distance") || 0);
let gameOver = false;

bestLabel.textContent = Math.floor(bestDistance);

const runner = {
  x: 190,
  y: GROUND_Y,
  width: 34,
  height: 76,
  vy: 0,
  onGround: true,
  jumpsUsed: 0,
  maxJumps: Number.POSITIVE_INFINITY,
  legPhase: 0,
  radius: 14,
};

const obstacles = [];
const gaps = [];
const airplanes = [];

let obstacleSpawnTimer = 0;
let airplaneSpawnTimer = 0;

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();

    if (gameOver) {
      resetGame();
      return;
    }

    jump();
  }
});

canvas.addEventListener("mousedown", (event) => {
  if (event.button === 0) {
    if (gameOver) {
      resetGame();
      return;
    }

    jump();
  }
});

function jump() {
  if (gameOver) {
    resetGame();
    return;
  }

  if (runner.jumpsUsed >= runner.maxJumps) {
    return;
  }

  runner.vy = -JUMP_SPEED;
  runner.onGround = false;
  runner.jumpsUsed += 1;
  statusLabel.textContent = "Keep climbing. You can jump again anytime.";
}

function resetGame() {
  distance = 0;
  worldSpeed = BASE_SPEED;
  gameOver = false;
  runner.y = GROUND_Y;
  runner.vy = 0;
  runner.onGround = true;
  runner.jumpsUsed = 0;
  obstacles.length = 0;
  gaps.length = 0;
  airplanes.length = 0;
  obstacleSpawnTimer = 0;
  airplaneSpawnTimer = randomRange(2.2, 4.1);
  statusLabel.textContent = "Fresh run. Press space to chain as many jumps as you want.";
}

function update(dt) {
  if (gameOver) {
    return;
  }

  distance += dt * (worldSpeed * 0.12);
  worldSpeed += dt * 3;
  distanceLabel.textContent = Math.floor(distance);
  runner.legPhase += dt * 12;

  obstacleSpawnTimer -= dt;
  if (obstacleSpawnTimer <= 0) {
    spawnObstacle();
    obstacleSpawnTimer = randomRange(1.05, 1.85);
  }

  airplaneSpawnTimer -= dt;
  if (airplaneSpawnTimer <= 0) {
    spawnAirplane();
    airplaneSpawnTimer = randomRange(2.8, 4.8);
  }

  maybeSpawnGap();

  const previousBottom = runner.y;
  const previousTop = runner.y - runner.height;
  runner.vy += GRAVITY * dt;
  runner.y += runner.vy * dt;
  runner.onGround = false;

  const runnerTop = runner.y - runner.height;
  if (runnerTop <= CEILING_Y) {
    runner.y = CEILING_Y + runner.height;
    runner.vy = Math.max(runner.vy, 0);
    statusLabel.textContent = "Ceiling bump. Stay below the skyline and dodge the planes.";
  }

  if (runner.y >= GROUND_Y) {
    runner.y = GROUND_Y;
    runner.vy = 0;
    runner.onGround = true;
    runner.jumpsUsed = 0;
  }

  runner.x = 190;

  for (const obstacle of obstacles) {
    obstacle.x -= worldSpeed * dt;
  }

  for (const gap of gaps) {
    gap.x -= worldSpeed * dt;
  }

  for (const airplane of airplanes) {
    airplane.x -= worldSpeed * dt * airplane.speedMultiplier;
  }

  while (obstacles.length && obstacles[0].x + obstacles[0].width < -50) {
    obstacles.shift();
  }

  while (gaps.length && gaps[0].x + gaps[0].width < -80) {
    gaps.shift();
  }

  while (airplanes.length && airplanes[0].x + airplanes[0].width < -80) {
    airplanes.shift();
  }

  const activeGap = gaps.find((gap) => runner.x > gap.x && runner.x < gap.x + gap.width);
  const landing = findPlatformLanding(previousBottom);
  if (landing) {
    runner.y = landing.y;
    runner.vy = 0;
    runner.onGround = true;
    runner.jumpsUsed = 0;
  }

  if (activeGap && runner.y >= GROUND_Y && !landing) {
    endRun("You dropped into a gap. Chain your jumps to clear it.");
    return;
  }

  for (const obstacle of obstacles) {
    if (isHazardCollision(obstacle, previousBottom, previousTop)) {
      endRun("You hit a car. Press space or left click to restart.");
      break;
    }
  }

  for (const airplane of airplanes) {
    if (isHazardCollision(airplane, previousBottom, previousTop)) {
      endRun("You clipped an airplane. Stay under the ceiling and weave through the air traffic.");
      break;
    }
  }
}

function spawnObstacle() {
  const width = randomRange(88, 128);
  const height = randomRange(42, 56);
  obstacles.push({
    type: "car",
    x: canvas.width + width,
    y: GROUND_Y - height,
    width,
    height,
    bodyColor: randomFrom(["#bf4342", "#30638e", "#4f772d", "#7f5539", "#7b2cbf"]),
    windowColor: randomFrom(["#dceaf7", "#c9f0ff", "#f2f6ff"]),
  });
}

function spawnAirplane() {
  const width = randomRange(118, 164);
  const height = randomRange(36, 48);
  airplanes.push({
    type: "plane",
    x: canvas.width + width + randomRange(40, 180),
    y: randomRange(CEILING_Y + 16, GROUND_Y - 210),
    width,
    height,
    speedMultiplier: randomRange(1.05, 1.3),
    bodyColor: randomFrom(["#f4f1de", "#d9ed92", "#bde0fe", "#ffd6a5"]),
    accentColor: randomFrom(["#e63946", "#457b9d", "#2a9d8f", "#ff7b00"]),
  });
}

function collides(player, obstacle) {
  const runnerBox = getRunnerBox(player);
  const obstaclePolygon = getObstaclePolygon(obstacle);
  return rectIntersectsPolygon(runnerBox, obstaclePolygon);
}

function overlapsHorizontally(player, obstacle) {
  const playerLeft = player.x - player.width / 2;
  const playerRight = player.x + player.width / 2;
  return playerRight > obstacle.x && playerLeft < obstacle.x + obstacle.width;
}

function findPlatformLanding(previousBottom) {
  if (runner.vy < 0) {
    return null;
  }

  const platforms = [...obstacles, ...airplanes];
  let bestLanding = null;

  for (const platform of platforms) {
    if (!overlapsHorizontally(runner, platform)) {
      continue;
    }

    const platformTop = getLandingSurfaceY(platform, runner);
    if (platformTop === null) {
      continue;
    }

    const withinLandingWindow =
      previousBottom <= platformTop + 2 && runner.y >= platformTop && runner.y <= platformTop + 30;

    if (!withinLandingWindow) {
      continue;
    }

    if (!bestLanding || platformTop < bestLanding.y) {
      bestLanding = { y: platformTop, platform };
    }
  }

  return bestLanding;
}

function isHazardCollision(obstacle, previousBottom, previousTop) {
  if (!collides(runner, obstacle)) {
    return false;
  }

  const landingSurfaceY = getLandingSurfaceY(obstacle, runner);
  const landedOnTop =
    landingSurfaceY !== null &&
    runner.vy >= 0 &&
    previousBottom <= landingSurfaceY + 2 &&
    runner.y <= landingSurfaceY + 1;

  if (landedOnTop) {
    return false;
  }

  const hitFromBelow = previousTop >= obstacle.y + obstacle.height - 2 && runner.y - runner.height < obstacle.y + obstacle.height;
  if (hitFromBelow) {
    return true;
  }

  return true;
}

function getRunnerBox(player) {
  return {
    left: player.x - player.width / 2,
    right: player.x + player.width / 2,
    top: player.y - player.height,
    bottom: player.y,
  };
}

function getObstaclePolygon(obstacle) {
  if (obstacle.type === "plane") {
    return getPlanePolygon(obstacle);
  }

  return getCarPolygon(obstacle);
}

function getCarPolygon(obstacle) {
  const roofHeight = obstacle.height * 0.45;
  return [
    { x: obstacle.x, y: obstacle.y + obstacle.height },
    { x: obstacle.x, y: obstacle.y + roofHeight },
    { x: obstacle.x + obstacle.width * 0.18, y: obstacle.y + roofHeight },
    { x: obstacle.x + obstacle.width * 0.34, y: obstacle.y },
    { x: obstacle.x + obstacle.width * 0.72, y: obstacle.y },
    { x: obstacle.x + obstacle.width * 0.87, y: obstacle.y + roofHeight },
    { x: obstacle.x + obstacle.width, y: obstacle.y + roofHeight },
    { x: obstacle.x + obstacle.width, y: obstacle.y + obstacle.height },
  ];
}

function getPlanePolygon(obstacle) {
  const wingY = obstacle.y + obstacle.height * 0.52;
  const tailX = obstacle.x + obstacle.width * 0.16;
  const noseX = obstacle.x + obstacle.width;
  return [
    { x: obstacle.x + obstacle.width * 0.04, y: obstacle.y - obstacle.height * 0.08 },
    { x: tailX, y: obstacle.y + obstacle.height * 0.22 },
    { x: obstacle.x + obstacle.width * 0.58, y: obstacle.y - obstacle.height * 0.2 },
    { x: obstacle.x + obstacle.width * 0.72, y: obstacle.y + obstacle.height * 0.14 },
    { x: noseX, y: obstacle.y + obstacle.height * 0.5 },
    { x: obstacle.x + obstacle.width * 0.72, y: obstacle.y + obstacle.height * 0.86 },
    { x: obstacle.x + obstacle.width * 0.6, y: obstacle.y + obstacle.height * 1.08 },
    { x: obstacle.x + obstacle.width * 0.38, y: wingY + 2 },
    { x: tailX, y: obstacle.y + obstacle.height * 0.78 },
    { x: obstacle.x + obstacle.width * 0.09, y: obstacle.y + obstacle.height * 0.4 },
  ];
}

function getLandingSurfaceY(obstacle, player) {
  const runnerBox = getRunnerBox(player);
  const sampleXs = [
    Math.max(obstacle.x + 1, Math.min(obstacle.x + obstacle.width - 1, player.x)),
    Math.max(obstacle.x + 1, Math.min(obstacle.x + obstacle.width - 1, runnerBox.left + 4)),
    Math.max(obstacle.x + 1, Math.min(obstacle.x + obstacle.width - 1, runnerBox.right - 4)),
  ];

  let surfaceY = null;
  for (const sampleX of sampleXs) {
    const y = getPolygonTopYAtX(getObstaclePolygon(obstacle), sampleX);
    if (y === null) {
      continue;
    }

    surfaceY = surfaceY === null ? y : Math.min(surfaceY, y);
  }

  return surfaceY;
}

function getPolygonTopYAtX(polygon, x) {
  let topY = null;

  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);

    if (x < minX || x > maxX) {
      continue;
    }

    if (a.x === b.x) {
      topY = topY === null ? Math.min(a.y, b.y) : Math.min(topY, a.y, b.y);
      continue;
    }

    const t = (x - a.x) / (b.x - a.x);
    const y = a.y + (b.y - a.y) * t;
    topY = topY === null ? y : Math.min(topY, y);
  }

  return topY;
}

function rectIntersectsPolygon(rect, polygon) {
  const rectPoints = [
    { x: rect.left, y: rect.top },
    { x: rect.right, y: rect.top },
    { x: rect.right, y: rect.bottom },
    { x: rect.left, y: rect.bottom },
  ];

  for (const point of rectPoints) {
    if (pointInPolygon(point, polygon)) {
      return true;
    }
  }

  for (const point of polygon) {
    if (point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom) {
      return true;
    }
  }

  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];

    if (
      lineIntersectsRect(a, b, rect)
    ) {
      return true;
    }
  }

  return false;
}

function lineIntersectsRect(a, b, rect) {
  const edges = [
    [{ x: rect.left, y: rect.top }, { x: rect.right, y: rect.top }],
    [{ x: rect.right, y: rect.top }, { x: rect.right, y: rect.bottom }],
    [{ x: rect.right, y: rect.bottom }, { x: rect.left, y: rect.bottom }],
    [{ x: rect.left, y: rect.bottom }, { x: rect.left, y: rect.top }],
  ];

  return edges.some(([c, d]) => segmentsIntersect(a, b, c, d));
}

function pointInPolygon(point, polygon) {
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersects =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi || 1e-9) + xi;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);

  if (o1 !== o2 && o3 !== o4) {
    return true;
  }

  return (
    (o1 === 0 && onSegment(a, c, b)) ||
    (o2 === 0 && onSegment(a, d, b)) ||
    (o3 === 0 && onSegment(c, a, d)) ||
    (o4 === 0 && onSegment(c, b, d))
  );
}

function orientation(a, b, c) {
  const value = (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y);
  if (Math.abs(value) < 0.0001) {
    return 0;
  }

  return value > 0 ? 1 : 2;
}

function onSegment(a, b, c) {
  return (
    b.x <= Math.max(a.x, c.x) &&
    b.x >= Math.min(a.x, c.x) &&
    b.y <= Math.max(a.y, c.y) &&
    b.y >= Math.min(a.y, c.y)
  );
}

function endRun(message) {
  gameOver = true;
  bestDistance = Math.max(bestDistance, distance);
  localStorage.setItem("parkour-best-distance", String(Math.floor(bestDistance)));
  bestLabel.textContent = Math.floor(bestDistance);
  statusLabel.textContent = message;
}

function maybeSpawnGap() {
  const lastGap = gaps[gaps.length - 1];
  if (lastGap && lastGap.x > canvas.width - 320) {
    return;
  }

  const shouldSpawn = Math.random() < 0.012;
  if (!shouldSpawn) {
    return;
  }

  const width = randomRange(210, 270);
  const x = canvas.width + randomRange(80, 200);
  gaps.push({ x, width });
}

function drawBackground() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const sunX = canvas.width - 180;
  const sunY = 120;
  const sunGradient = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 110);
  sunGradient.addColorStop(0, "rgba(255, 245, 211, 0.95)");
  sunGradient.addColorStop(1, "rgba(255, 245, 211, 0)");
  ctx.fillStyle = sunGradient;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
  ctx.fill();

  drawSkyline();
  drawGround();
}

function drawSkyline() {
  ctx.save();
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = "#80584e";
  for (let i = 0; i < 7; i += 1) {
    const x = i * 180 - (distance * 5) % 180;
    const height = 120 + (i % 3) * 45;
    ctx.fillRect(x, GROUND_Y - height, 110, height);
  }
  ctx.restore();
}

function drawGround() {
  ctx.fillStyle = "#7b5e57";
  ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

  for (const gap of gaps) {
    ctx.fillStyle = "#241611";
    ctx.fillRect(gap.x, GROUND_Y - 6, gap.width, canvas.height - GROUND_Y + 8);

    ctx.fillStyle = "#3a241d";
    ctx.beginPath();
    ctx.moveTo(gap.x, GROUND_Y);
    ctx.lineTo(gap.x + 24, GROUND_Y + 36);
    ctx.lineTo(gap.x + gap.width - 24, GROUND_Y + 36);
    ctx.lineTo(gap.x + gap.width, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = "#302726";
  for (let i = 0; i < canvas.width + 100; i += 50) {
    const offset = (i + (distance * 10) % 50) % (canvas.width + 50);
    const inGap = gaps.some((gap) => offset - 18 < gap.x + gap.width && offset + 8 > gap.x);
    if (!inGap) {
      ctx.fillRect(offset - 18, GROUND_Y + 18, 26, 90);
    }
  }

  ctx.fillStyle = "#c98f65";
  let edgeStart = 0;
  const sortedGaps = [...gaps].sort((a, b) => a.x - b.x);
  for (const gap of sortedGaps) {
    if (gap.x > edgeStart) {
      ctx.fillRect(edgeStart, GROUND_Y - 6, gap.x - edgeStart, 12);
    }
    edgeStart = gap.x + gap.width;
  }
  if (edgeStart < canvas.width) {
    ctx.fillRect(edgeStart, GROUND_Y - 6, canvas.width - edgeStart, 12);
  }
}

function drawObstacles() {
  for (const obstacle of obstacles) {
    const wheelY = obstacle.y + obstacle.height;
    const roofHeight = obstacle.height * 0.45;

    ctx.fillStyle = obstacle.bodyColor;
    ctx.fillRect(obstacle.x, obstacle.y + roofHeight, obstacle.width, obstacle.height - roofHeight);

    ctx.beginPath();
    ctx.moveTo(obstacle.x + obstacle.width * 0.18, obstacle.y + roofHeight);
    ctx.lineTo(obstacle.x + obstacle.width * 0.34, obstacle.y);
    ctx.lineTo(obstacle.x + obstacle.width * 0.72, obstacle.y);
    ctx.lineTo(obstacle.x + obstacle.width * 0.87, obstacle.y + roofHeight);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = obstacle.windowColor;
    ctx.fillRect(
      obstacle.x + obstacle.width * 0.28,
      obstacle.y + roofHeight * 0.18,
      obstacle.width * 0.18,
      roofHeight * 0.62
    );
    ctx.fillRect(
      obstacle.x + obstacle.width * 0.5,
      obstacle.y + roofHeight * 0.18,
      obstacle.width * 0.16,
      roofHeight * 0.62
    );

    ctx.fillStyle = "#ffd166";
    ctx.fillRect(obstacle.x + obstacle.width - 10, obstacle.y + obstacle.height * 0.54, 6, 8);

    ctx.fillStyle = "#1f1a17";
    for (const wheelX of [obstacle.x + obstacle.width * 0.24, obstacle.x + obstacle.width * 0.78]) {
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#adb5bd";
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1f1a17";
    }
  }

  for (const airplane of airplanes) {
    const wingY = airplane.y + airplane.height * 0.52;
    const tailX = airplane.x + airplane.width * 0.16;
    const noseX = airplane.x + airplane.width;

    ctx.fillStyle = airplane.bodyColor;
    ctx.beginPath();
    ctx.moveTo(tailX, airplane.y + airplane.height * 0.22);
    ctx.lineTo(airplane.x + airplane.width * 0.72, airplane.y + airplane.height * 0.14);
    ctx.lineTo(noseX, airplane.y + airplane.height * 0.5);
    ctx.lineTo(airplane.x + airplane.width * 0.72, airplane.y + airplane.height * 0.86);
    ctx.lineTo(tailX, airplane.y + airplane.height * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = airplane.accentColor;
    ctx.beginPath();
    ctx.moveTo(airplane.x + airplane.width * 0.34, wingY);
    ctx.lineTo(airplane.x + airplane.width * 0.58, airplane.y - airplane.height * 0.2);
    ctx.lineTo(airplane.x + airplane.width * 0.62, wingY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(airplane.x + airplane.width * 0.38, wingY + 2);
    ctx.lineTo(airplane.x + airplane.width * 0.6, airplane.y + airplane.height * 1.08);
    ctx.lineTo(airplane.x + airplane.width * 0.66, wingY + 4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tailX, airplane.y + airplane.height * 0.28);
    ctx.lineTo(airplane.x + airplane.width * 0.04, airplane.y - airplane.height * 0.08);
    ctx.lineTo(airplane.x + airplane.width * 0.09, airplane.y + airplane.height * 0.4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#8ecae6";
    ctx.fillRect(
      airplane.x + airplane.width * 0.56,
      airplane.y + airplane.height * 0.32,
      airplane.width * 0.14,
      airplane.height * 0.12
    );
  }
}

function drawRunner() {
  const headX = runner.x;
  const headY = runner.y - runner.height + 14;
  const bodyTopY = headY + 16;
  const bodyBottomY = runner.y - 22;
  const armSwing = Math.sin(runner.legPhase) * 10;
  const legSwing = Math.sin(runner.legPhase) * 12;

  ctx.strokeStyle = "#182126";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(headX, bodyTopY);
  ctx.lineTo(headX, bodyBottomY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(headX, bodyTopY + 14);
  ctx.lineTo(headX - 18 - armSwing, bodyTopY + 26);
  ctx.moveTo(headX, bodyTopY + 14);
  ctx.lineTo(headX + 18 + armSwing, bodyTopY + 18);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(headX, bodyBottomY);
  ctx.lineTo(headX - 14 - legSwing, runner.y);
  ctx.moveTo(headX, bodyBottomY);
  ctx.lineTo(headX + 14 + legSwing, runner.y);
  ctx.stroke();

  ctx.fillStyle = "#182126";
  ctx.beginPath();
  ctx.arc(headX, headY, runner.radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawGameOver() {
  if (!gameOver) {
    return;
  }

  ctx.fillStyle = "rgba(27, 16, 11, 0.58)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#fff7e4";
  ctx.textAlign = "center";
  ctx.font = "bold 52px Trebuchet MS";
  ctx.fillText("Run Over", canvas.width / 2, canvas.height / 2 - 26);

  ctx.font = "24px Trebuchet MS";
  ctx.fillText("Press space or left click to try again", canvas.width / 2, canvas.height / 2 + 22);
}

function draw() {
  drawBackground();
  drawObstacles();
  drawRunner();
  drawGameOver();
}

function frame(time) {
  const dt = Math.min((time - lastTime) / 1000 || 0, MAX_DT);
  lastTime = time;

  update(dt);
  draw();
  requestAnimationFrame(frame);
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function randomFrom(values) {
  return values[Math.floor(Math.random() * values.length)];
}

resetGame();
requestAnimationFrame(frame);
