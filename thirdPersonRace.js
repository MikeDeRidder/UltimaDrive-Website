import {
  WebGLRenderer,
  SRGBColorSpace,
  PCFSoftShadowMap,
  Scene,
  Color,
  Fog,
  PerspectiveCamera,
  HemisphereLight,
  DirectionalLight,
  Group,
  Mesh,
  CircleGeometry,
  MeshStandardMaterial,
  CatmullRomCurve3,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
  LineLoop,
  LineBasicMaterial,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  SphereGeometry,
} from 'three';

const THREE = {
  WebGLRenderer,
  SRGBColorSpace,
  PCFSoftShadowMap,
  Scene,
  Color,
  Fog,
  PerspectiveCamera,
  HemisphereLight,
  DirectionalLight,
  Group,
  Mesh,
  CircleGeometry,
  MeshStandardMaterial,
  CatmullRomCurve3,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
  LineLoop,
  LineBasicMaterial,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  SphereGeometry,
};

const STORAGE_KEY = 'ultima-best-score';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function didPassParam(previous, current, param) {
  if (previous <= current) {
    return param > previous && param <= current;
  }
  return param > previous || param <= current;
}

export class ThirdPersonRace {
  constructor({
    canvas,
    scoreEl,
    speedEl,
    distanceEl,
    nitroEl,
    bestEl,
    stateEl,
    statusEl,
    lapEl,
    checkpointEl,
  }) {
    this.canvas = canvas;
    this.scoreEl = scoreEl;
    this.speedEl = speedEl;
    this.distanceEl = distanceEl;
    this.nitroEl = nitroEl;
    this.bestEl = bestEl;
    this.stateEl = stateEl;
    this.statusEl = statusEl;
    this.lapEl = lapEl;
    this.checkpointEl = checkpointEl;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.trackCurve = null;
    this.trackLength = 1;

    this.playerCar = null;
    this.traffic = [];
    this.checkpointMarkers = [];
    this.clouds = [];
    this.decorElements = [];

    this.animationFrame = 0;
    this.lastTime = 0;
    this.running = false;

    this.world = {
      trackWidth: 26,
      sideSafeMargin: 2.4,
      lapsToWin: 3,
      checkpointCount: 8,
    };

    this.state = {
      speed: 42,
      progress: 0,
      previousProgress: 0,
      lateralOffset: 0,
      nitro: 100,
      distance: 0,
      score: 0,
      bestScore: Number(localStorage.getItem(STORAGE_KEY) ?? 0),
      lap: 1,
      nextCheckpoint: 0,
      steering: 0,
    };

    this.input = {
      left: false,
      right: false,
      accelerate: false,
      brake: false,
      nitro: false,
    };

    this.checkpointParams = Array.from({ length: this.world.checkpointCount }, (_, index) => {
      return (index + 1) / (this.world.checkpointCount + 1);
    });

    if (!canvas) {
      this.setStatus('Fout', 'Het racecanvas kon niet worden geladen.');
      return;
    }

    this.initRenderer();
    this.createScene();
    this.resetRace();
    this.renderFrame();
    this.updateHud(true);

    this.handleResize = this.handleResize.bind(this);
    window.addEventListener('resize', this.handleResize);
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.canvas.clientWidth || this.canvas.width, this.canvas.clientHeight || this.canvas.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  createScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7fd0ff');
    this.scene.fog = new THREE.Fog('#b9e6ff', 140, 520);

    this.camera = new THREE.PerspectiveCamera(64, 1, 0.1, 900);
    this.camera.position.set(0, 8, 16);

    const hemi = new THREE.HemisphereLight('#d4eeff', '#3f6f49', 1.25);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff4cf', 1.2);
    sun.position.set(50, 85, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -160;
    sun.shadow.camera.right = 160;
    sun.shadow.camera.top = 160;
    sun.shadow.camera.bottom = -160;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 420;
    this.scene.add(sun);

    const roadGroup = this.createTrackAndCity();
    this.scene.add(roadGroup);
    this.createClouds(this.scene);

    this.playerCar = this.createCar('#5f8cff');
    this.playerCar.position.y = 0.78;
    this.scene.add(this.playerCar);
  }

  createTrackAndCity() {
    const group = new THREE.Group();

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(360, 120),
      new THREE.MeshStandardMaterial({ color: '#41a85e', roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    const points = [
      new THREE.Vector3(-108, 0, -28),
      new THREE.Vector3(-58, 0, -148),
      new THREE.Vector3(34, 0, -182),
      new THREE.Vector3(156, 0, -122),
      new THREE.Vector3(192, 0, -24),
      new THREE.Vector3(172, 0, 82),
      new THREE.Vector3(88, 0, 176),
      new THREE.Vector3(-24, 0, 198),
      new THREE.Vector3(-142, 0, 142),
      new THREE.Vector3(-188, 0, 36),
    ];

    this.trackCurve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.16);
    this.trackLength = this.trackCurve.getLength();

    const segments = 720;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let index = 0; index <= segments; index += 1) {
      const t = index / segments;
      const point = this.trackCurve.getPointAt(t);
      const tangent = this.trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

      const leftPoint = point.clone().addScaledVector(right, -this.world.trackWidth / 2);
      const rightPoint = point.clone().addScaledVector(right, this.world.trackWidth / 2);

      leftPoint.y = 0.08;
      rightPoint.y = 0.08;

      positions.push(leftPoint.x, leftPoint.y, leftPoint.z);
      positions.push(rightPoint.x, rightPoint.y, rightPoint.z);

      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, t * 26, 1, t * 26);

      if (index < segments) {
        const base = index * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const roadGeometry = new THREE.BufferGeometry();
    roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeometry.setIndex(indices);

    const road = new THREE.Mesh(
      roadGeometry,
      new THREE.MeshStandardMaterial({ color: '#3b404f', roughness: 0.86, metalness: 0.05 }),
    );
    road.receiveShadow = true;
    group.add(road);

    const laneMarkers = new THREE.Group();
    for (let index = 0; index < 220; index += 1) {
      const t = index / 220;
      const point = this.trackCurve.getPointAt(t);
      const tangent = this.trackCurve.getTangentAt(t).normalize();

      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.03, 1.6),
        new THREE.MeshStandardMaterial({ color: '#f9f7ef', roughness: 0.48 }),
      );
      dash.position.set(point.x, 0.13, point.z);
      dash.lookAt(point.clone().addScaledVector(tangent, 5));
      laneMarkers.add(dash);
    }
    group.add(laneMarkers);

    const roadEdge = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#35517a',
      emissiveIntensity: 0.18,
      roughness: 0.46,
    });
    for (let index = 0; index < 420; index += 1) {
      const t = index / 420;
      const point = this.trackCurve.getPointAt(t);
      const tangent = this.trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

      const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.8), roadEdge);
      leftBlock.position.copy(point).addScaledVector(right, -this.world.trackWidth / 2 - 0.2);
      leftBlock.position.y = 0.12;
      leftBlock.lookAt(leftBlock.position.clone().addScaledVector(tangent, 6));
      leftBlock.castShadow = true;
      group.add(leftBlock);

      const rightBlock = leftBlock.clone();
      rightBlock.position.copy(point).addScaledVector(right, this.world.trackWidth / 2 + 0.2);
      rightBlock.position.y = 0.12;
      group.add(rightBlock);
    }

    const barrierMat = new THREE.MeshStandardMaterial({
      color: '#dce8ff',
      emissive: '#293d66',
      emissiveIntensity: 0.14,
      roughness: 0.56,
    });
    for (let index = 0; index < 320; index += 1) {
      const t = index / 320;
      const point = this.trackCurve.getPointAt(t);
      const tangent = this.trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

      const leftBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 1.25), barrierMat);
      leftBarrier.position.copy(point).addScaledVector(right, -this.world.trackWidth / 2 - 1.25);
      leftBarrier.position.y = 0.36;
      leftBarrier.lookAt(leftBarrier.position.clone().addScaledVector(tangent, 7));
      leftBarrier.castShadow = true;
      group.add(leftBarrier);

      const rightBarrier = leftBarrier.clone();
      rightBarrier.position.copy(point).addScaledVector(right, this.world.trackWidth / 2 + 1.25);
      rightBarrier.position.y = 0.36;
      group.add(rightBarrier);
    }

    const leftEdgePoints = [];
    const rightEdgePoints = [];
    for (let index = 0; index <= 420; index += 1) {
      const t = index / 420;
      const point = this.trackCurve.getPointAt(t);
      const tangent = this.trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();
      leftEdgePoints.push(point.clone().addScaledVector(right, -this.world.trackWidth / 2 - 0.45).setY(0.24));
      rightEdgePoints.push(point.clone().addScaledVector(right, this.world.trackWidth / 2 + 0.45).setY(0.24));
    }

    const leftEdgeLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(leftEdgePoints),
      new THREE.LineBasicMaterial({ color: '#ffd95c', transparent: true, opacity: 0.95 }),
    );
    const rightEdgeLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(rightEdgePoints),
      new THREE.LineBasicMaterial({ color: '#ffd95c', transparent: true, opacity: 0.95 }),
    );
    group.add(leftEdgeLine, rightEdgeLine);

    this.createCheckpointMarkers(group);
    this.createCityBuildings(group);
    this.createTrees(group);
    this.createTrackDecor(group);

    return group;
  }

  createClouds(group) {
    this.clouds = [];
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#d6e9ff',
      emissiveIntensity: 0.35,
      roughness: 0.95,
    });

    for (let index = 0; index < 22; index += 1) {
      const cloud = new THREE.Group();
      const x = -260 + Math.random() * 520;
      const z = -260 + Math.random() * 520;
      const y = 54 + Math.random() * 24;
      const parts = 3 + Math.floor(Math.random() * 3);

      for (let partIndex = 0; partIndex < parts; partIndex += 1) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(3.6 + Math.random() * 2.2, 10, 8),
          cloudMat,
        );
        puff.position.set(
          (Math.random() - 0.5) * 7,
          (Math.random() - 0.4) * 2.5,
          (Math.random() - 0.5) * 5,
        );
        cloud.add(puff);
      }

      cloud.position.set(x, y, z);
      cloud.userData = { drift: 0.8 + Math.random() * 0.9 };
      this.clouds.push(cloud);
      group.add(cloud);
    }
  }

  createCheckpointMarkers(group) {
    const activeMat = new THREE.MeshStandardMaterial({
      color: '#2dffc6',
      emissive: '#0f4a3b',
      emissiveIntensity: 0.55,
      roughness: 0.45,
    });

    const idleMat = new THREE.MeshStandardMaterial({
      color: '#4f668f',
      emissive: '#0b1324',
      emissiveIntensity: 0.3,
      roughness: 0.6,
    });

    this.checkpointMarkers = this.checkpointParams.map((param) => {
      const point = this.trackCurve.getPointAt(param);
      const tangent = this.trackCurve.getTangentAt(param).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

      const marker = new THREE.Group();

      const leftPole = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 0.55), idleMat.clone());
      leftPole.position.copy(point).addScaledVector(right, -this.world.trackWidth * 0.48);
      leftPole.position.y = 2.1;
      leftPole.castShadow = true;

      const rightPole = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 0.55), idleMat.clone());
      rightPole.position.copy(point).addScaledVector(right, this.world.trackWidth * 0.48);
      rightPole.position.y = 2.1;
      rightPole.castShadow = true;

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(this.world.trackWidth * 0.96, 0.35, 0.35), idleMat.clone());
      topBar.position.copy(point);
      topBar.position.y = 4.15;
      topBar.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), right);

      marker.add(leftPole, rightPole, topBar);
      group.add(marker);

      return {
        parts: [leftPole, rightPole, topBar],
        activeMat,
        idleMat,
      };
    });
  }

  createCityBuildings(group) {
    const buildingPalette = ['#1a253d', '#1d2b47', '#22325a', '#283b66'];

    for (let index = 0; index < 150; index += 1) {
      const radius = 55 + Math.random() * 150;
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      if (this.distanceToTrack2D(x, z) < this.world.trackWidth * 0.85) {
        continue;
      }

      const width = 4 + Math.random() * 10;
      const depth = 4 + Math.random() * 10;
      const height = 8 + Math.random() * 46;

      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({
          color: buildingPalette[Math.floor(Math.random() * buildingPalette.length)],
          emissive: '#10182d',
          emissiveIntensity: 0.42,
          roughness: 0.72,
        }),
      );

      building.position.set(x, height / 2, z);
      building.castShadow = true;
      building.receiveShadow = true;
      group.add(building);
    }
  }

  createTrees(group) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#7b5132', roughness: 0.92 });
    const leafPalette = ['#37a252', '#41b95f', '#2f8f47'];

    for (let index = 0; index < 180; index += 1) {
      const radius = 45 + Math.random() * 175;
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      if (this.distanceToTrack2D(x, z) < this.world.trackWidth * 1.12) {
        continue;
      }

      const tree = new THREE.Group();
      const trunkHeight = 1.9 + Math.random() * 1.3;
      const crownSize = 1.2 + Math.random() * 0.9;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, trunkHeight, 8), trunkMat);
      trunk.position.y = trunkHeight / 2;
      trunk.castShadow = true;
      tree.add(trunk);

      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(crownSize, 10, 8),
        new THREE.MeshStandardMaterial({
          color: leafPalette[Math.floor(Math.random() * leafPalette.length)],
          roughness: 0.75,
        }),
      );
      leaves.position.y = trunkHeight + crownSize * 0.45;
      leaves.castShadow = true;
      tree.add(leaves);

      tree.position.set(x, 0, z);
      group.add(tree);
    }
  }

  createTrackDecor(group) {
    this.decorElements = [];
    const postMat = new THREE.MeshStandardMaterial({ color: '#526a8f', roughness: 0.62 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: '#ffe38c',
      emissive: '#ffbe3d',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const bannerPalette = ['#ff7f7f', '#7fb5ff', '#7fffba', '#ffd97f'];

    for (let index = 0; index < 95; index += 1) {
      const t = index / 95;
      const point = this.trackCurve.getPointAt(t);
      const tangent = this.trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();
      const side = index % 2 === 0 ? 1 : -1;

      const base = point.clone().addScaledVector(right, side * (this.world.trackWidth / 2 + 5.2));

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.4, 8), postMat);
      post.position.set(base.x, 2.2, base.z);
      post.castShadow = true;
      group.add(post);

      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), glowMat);
      lamp.position.set(base.x, 4.5, base.z);
      group.add(lamp);

      if (index % 3 === 0) {
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(2.4, 1.1),
          new THREE.MeshStandardMaterial({
            color: bannerPalette[index % bannerPalette.length],
            emissive: '#1f2a40',
            emissiveIntensity: 0.22,
            roughness: 0.45,
          }),
        );
        banner.position.set(base.x, 3, base.z);
        banner.lookAt(point.x, 2.8, point.z);
        group.add(banner);
      }
    }
  }

  distanceToTrack2D(x, z) {
    let min = Number.POSITIVE_INFINITY;

    for (let sample = 0; sample <= 220; sample += 1) {
      const point = this.trackCurve.getPointAt(sample / 220);
      const dx = point.x - x;
      const dz = point.z - z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      if (distance < min) {
        min = distance;
      }
    }

    return min;
  }

  createCar(color) {
    const car = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.3 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#dce7ff', metalness: 0.65, roughness: 0.22 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#91a7d8',
      emissive: '#1b2f52',
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.2,
    });
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#fff1c7',
      emissive: '#ffc95e',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: '#ff6a78',
      emissive: '#a80b2f',
      emissiveIntensity: 0.8,
      roughness: 0.28,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#10141d', roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#cfd8ec', metalness: 0.75, roughness: 0.25 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.62, 4.45), bodyMat);
    body.castShadow = true;
    car.add(body);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.28, 1.55), bodyMat);
    hood.position.set(0, 0.46, 1.12);
    hood.rotation.x = -0.08;
    hood.castShadow = true;
    car.add(hood);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.44, 1.52), trimMat);
    roof.position.set(0, 0.86, -0.2);
    roof.castShadow = true;
    car.add(roof);

    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.54), glassMat);
    windshield.position.set(0, 0.84, 0.53);
    windshield.rotation.x = -0.62;
    car.add(windshield);

    const rearWindow = windshield.clone();
    rearWindow.position.set(0, 0.82, -0.93);
    rearWindow.rotation.x = 0.52;
    car.add(rearWindow);

    const sideSkirtLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 3.18), bodyMat);
    sideSkirtLeft.position.set(-1.12, 0.18, -0.05);
    sideSkirtLeft.castShadow = true;
    car.add(sideSkirtLeft);

    const sideSkirtRight = sideSkirtLeft.clone();
    sideSkirtRight.position.x = 1.12;
    car.add(sideSkirtRight);

    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.24, 1.1), bodyMat);
    rearDeck.position.set(0, 0.5, -1.5);
    rearDeck.castShadow = true;
    car.add(rearDeck);

    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.12, 0.3), trimMat);
    spoiler.position.set(0, 0.82, -2.04);
    car.add(spoiler);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.3), trimMat);
    frontBumper.position.set(0, 0.22, 2.24);
    frontBumper.castShadow = true;
    car.add(frontBumper);

    const backBumper = frontBumper.clone();
    backBumper.position.z = -2.25;
    car.add(backBumper);

    const headLightL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), lightMat);
    headLightL.position.set(-0.58, 0.33, 2.25);
    car.add(headLightL);

    const headLightR = headLightL.clone();
    headLightR.position.x = 0.58;
    car.add(headLightR);

    const brakeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.08), brakeMat);
    brakeLeft.position.set(-0.58, 0.33, -2.26);
    car.add(brakeLeft);

    const brakeRight = brakeLeft.clone();
    brakeRight.position.x = 0.58;
    car.add(brakeRight);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.34, 1.2), glassMat);
    cabin.position.set(0, 0.98, -0.2);
    cabin.castShadow = true;
    car.add(cabin);

    const wheelGeometry = new THREE.CylinderGeometry(0.38, 0.38, 0.34, 18);
    wheelGeometry.rotateZ(Math.PI / 2);

    const rimGeometry = new THREE.CylinderGeometry(0.18, 0.18, 0.38, 12);
    rimGeometry.rotateZ(Math.PI / 2);

    const offsets = [
      [-0.98, -0.18, 1.38],
      [0.98, -0.18, 1.38],
      [-0.98, -0.18, -1.42],
      [0.98, -0.18, -1.42],
    ];

    offsets.forEach(([x, y, z]) => {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMat);
      wheel.position.set(x, y, z);
      wheel.castShadow = true;
      car.add(wheel);

      const rim = new THREE.Mesh(rimGeometry, rimMat);
      rim.position.set(x, y, z);
      rim.castShadow = true;
      car.add(rim);
    });

    return car;
  }

  spawnTraffic() {
    this.traffic.forEach((vehicle) => {
      this.scene.remove(vehicle.mesh);
    });
    this.traffic = [];

    for (let i = 0; i < 7; i += 1) {
      const car = this.createCar(['#ff6d8a', '#ffd86a', '#63dfff', '#8cf7a6'][i % 4]);
      const progress = (i * 0.13 + 0.17) % 1;
      const offset = (Math.random() * 2 - 1) * (this.world.trackWidth * 0.28);
      const speed = 31 + Math.random() * 18;

      car.position.y = 0.78;
      this.scene.add(car);
      this.traffic.push({ mesh: car, progress, offset, speed });
    }
  }

  setInputState(inputName, pressed) {
    if (Object.prototype.hasOwnProperty.call(this.input, inputName)) {
      this.input[inputName] = pressed;
    }
  }

  setStatus(mode, message) {
    if (this.stateEl) {
      this.stateEl.textContent = mode;
    }
    if (this.statusEl) {
      this.statusEl.textContent = message;
    }
  }

  updateCheckpointVisuals() {
    this.checkpointMarkers.forEach((checkpoint, index) => {
      const isActive = index === this.state.nextCheckpoint;
      checkpoint.parts.forEach((part) => {
        part.material = isActive ? checkpoint.activeMat : checkpoint.idleMat;
      });
    });
  }

  resetRace() {
    this.state.speed = 42;
    this.state.progress = 0;
    this.state.previousProgress = 0;
    this.state.lateralOffset = 0;
    this.state.nitro = 100;
    this.state.distance = 0;
    this.state.score = 0;
    this.state.lap = 1;
    this.state.nextCheckpoint = 0;
    this.state.steering = 0;

    this.spawnTraffic();
    this.updateCheckpointVisuals();
    this.placeCarFromState();
    this.updateHud();
  }

  start() {
    if (!this.renderer || this.running) {
      return;
    }

    this.resetRace();
    this.running = true;
    this.lastTime = performance.now();
    this.setStatus('Racen', 'Race gestart. Pak checkpoints op volgorde en finish 3 rondes.');
    this.animationFrame = requestAnimationFrame((time) => this.loop(time));
  }

  restart() {
    this.pause();
    this.start();
  }

  pause() {
    this.running = false;
    cancelAnimationFrame(this.animationFrame);
  }

  renderOnce() {
    this.renderFrame();
  }

  finishRace() {
    this.running = false;
    cancelAnimationFrame(this.animationFrame);

    if (this.state.score > this.state.bestScore) {
      this.state.bestScore = Math.floor(this.state.score);
      localStorage.setItem(STORAGE_KEY, String(this.state.bestScore));
      this.setStatus('Gefinisht', `Race voltooid. Nieuw record: ${this.state.bestScore}`);
    } else {
      this.setStatus('Gefinisht', `Race voltooid. Score: ${Math.floor(this.state.score)}`);
    }

    this.updateHud(true);
  }

  crash(message) {
    this.running = false;
    cancelAnimationFrame(this.animationFrame);

    if (this.state.score > this.state.bestScore) {
      this.state.bestScore = Math.floor(this.state.score);
      localStorage.setItem(STORAGE_KEY, String(this.state.bestScore));
      this.setStatus('Gecrasht', `${message} Nieuw record: ${this.state.bestScore}`);
    } else {
      this.setStatus('Gecrasht', message);
    }

    this.updateHud(true);
  }

  handleCheckpoints(previous, current) {
    const crossed = [];

    this.checkpointParams.forEach((param, index) => {
      if (didPassParam(previous, current, param)) {
        crossed.push({ index, param });
      }
    });

    if (previous > current) {
      if (this.state.nextCheckpoint >= this.world.checkpointCount) {
        this.state.lap += 1;
        this.state.nextCheckpoint = 0;
        this.state.score += 800;
        this.setStatus('Checkpoint', `Ronde ${this.state.lap - 1} voltooid. Ga door!`);
      } else {
        this.state.nextCheckpoint = 0;
        this.setStatus('Waarschuwing', 'Checkpoints niet in volgorde. Deze ronde opnieuw opbouwen.');
      }
    }

    crossed
      .sort((a, b) => a.param - b.param)
      .forEach((crossedCheckpoint) => {
        if (crossedCheckpoint.index === this.state.nextCheckpoint) {
          this.state.nextCheckpoint += 1;
          this.state.score += 320;
          this.setStatus('Checkpoint', `Checkpoint ${crossedCheckpoint.index + 1}/${this.world.checkpointCount} behaald.`);
          this.updateCheckpointVisuals();
        }
      });

    if (this.state.lap > this.world.lapsToWin) {
      this.finishRace();
    }
  }

  placeCarFromState() {
    const center = this.trackCurve.getPointAt(this.state.progress);
    const tangent = this.trackCurve.getTangentAt(this.state.progress).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

    const carPosition = center.clone().addScaledVector(right, this.state.lateralOffset);
    carPosition.y = 0.78;

    this.playerCar.position.copy(carPosition);

    const forwardTarget = carPosition.clone().addScaledVector(tangent, 12);
    this.playerCar.lookAt(forwardTarget);
  }

  updateTraffic(delta) {
    const playerPos = this.playerCar.position;

    this.traffic.forEach((vehicle) => {
      vehicle.progress = (vehicle.progress + ((vehicle.speed * delta) / this.trackLength)) % 1;

      const center = this.trackCurve.getPointAt(vehicle.progress);
      const tangent = this.trackCurve.getTangentAt(vehicle.progress).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

      const position = center.clone().addScaledVector(right, vehicle.offset);
      position.y = 0.78;
      vehicle.mesh.position.copy(position);
      vehicle.mesh.lookAt(position.clone().addScaledVector(tangent, 12));

      const dx = position.x - playerPos.x;
      const dz = position.z - playerPos.z;
      const separation = Math.sqrt(dx * dx + dz * dz);
      if (separation < 2.35 && this.running) {
        this.crash(`Botsing met verkeer. Score: ${Math.floor(this.state.score)}.`);
      }
    });
  }

  updateCamera(delta) {
    const tangent = this.trackCurve.getTangentAt(this.state.progress).normalize();
    const up = new THREE.Vector3(0, 1, 0);

    const targetCameraPos = this.playerCar.position
      .clone()
      .addScaledVector(tangent, -13)
      .addScaledVector(up, 6.2);

    this.camera.position.lerp(targetCameraPos, 1 - Math.exp(-delta * 6.4));

    const lookTarget = this.playerCar.position.clone().addScaledVector(tangent, 20).addScaledVector(up, 1.5);
    this.camera.lookAt(lookTarget);
  }

  updateHud(initial = false) {
    if (this.scoreEl) {
      this.scoreEl.textContent = String(Math.floor(this.state.score));
    }

    if (this.speedEl) {
      this.speedEl.textContent = String(Math.floor(this.state.speed * 2.95));
    }

    if (this.distanceEl) {
      this.distanceEl.textContent = (this.state.distance / 1000).toFixed(2);
    }

    if (this.nitroEl) {
      this.nitroEl.textContent = `${Math.floor(this.state.nitro)}%`;
    }

    if (this.bestEl && (initial || this.bestEl.textContent !== String(this.state.bestScore))) {
      this.bestEl.textContent = String(this.state.bestScore);
    }

    if (this.lapEl) {
      this.lapEl.textContent = `${Math.min(this.state.lap, this.world.lapsToWin)}/${this.world.lapsToWin}`;
    }

    if (this.checkpointEl) {
      this.checkpointEl.textContent = `${Math.min(this.state.nextCheckpoint + 1, this.world.checkpointCount)}/${this.world.checkpointCount}`;
    }
  }

  updatePhysics(delta) {
    this.state.previousProgress = this.state.progress;

    const steerInput = Number(this.input.right) - Number(this.input.left);
    const accelInput = Number(this.input.accelerate) - Number(this.input.brake);

    const drag = 0.9;
    const accelPower = 31;
    const brakePower = 46;
    const nitroActive = this.input.nitro && this.state.nitro > 1;

    this.state.speed += accelInput * accelPower * delta;
    this.state.speed -= drag * this.state.speed * delta * 0.22;

    if (nitroActive) {
      this.state.speed += 28 * delta;
      this.state.nitro -= 28 * delta;
    } else {
      this.state.nitro += 9 * delta;
    }

    if (this.input.brake) {
      this.state.speed -= brakePower * delta;
    }

    this.state.speed = clamp(this.state.speed, 18, 88);
    this.state.nitro = clamp(this.state.nitro, 0, 100);

    const targetSteering = steerInput * 1;
    const steerResponse = 7.4;
    this.state.steering += (targetSteering - this.state.steering) * Math.min(1, delta * steerResponse);

    const steeringPower = 5.8 + this.state.speed * 0.012;
    this.state.lateralOffset += this.state.steering * steeringPower * delta;

    if (steerInput === 0) {
      this.state.lateralOffset *= Math.max(0, 1 - delta * 1.05);
    }

    const lateralLimit = this.world.trackWidth / 2 - this.world.sideSafeMargin;
    const hardLimit = lateralLimit + 6.8;

    if (Math.abs(this.state.lateralOffset) > lateralLimit) {
      this.state.speed = Math.max(20, this.state.speed - 30 * delta);
    }

    if (Math.abs(this.state.lateralOffset) > hardLimit) {
      this.crash(`Je verliet de track. Score: ${Math.floor(this.state.score)}.`);
      return;
    }

    this.state.progress = (this.state.progress + ((this.state.speed * delta) / this.trackLength)) % 1;
    this.state.distance += this.state.speed * delta;
    this.state.score += this.state.speed * delta * (1.3 + this.state.lap * 0.12);

    this.handleCheckpoints(this.state.previousProgress, this.state.progress);
    this.placeCarFromState();
  }

  renderFrame() {
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  loop(time) {
    if (!this.running) {
      this.renderFrame();
      return;
    }

    const delta = Math.min(0.042, (time - this.lastTime) / 1000 || 0.016);
    this.lastTime = time;

    this.updatePhysics(delta);

    if (this.running) {
      this.updateAtmosphere(delta);
      this.updateTraffic(delta);
      this.updateCamera(delta);
      this.updateHud();
    }

    this.renderFrame();

    if (this.running) {
      this.animationFrame = requestAnimationFrame((nextTime) => this.loop(nextTime));
    }
  }

  handleResize() {
    if (!this.camera || !this.renderer || !this.canvas) {
      return;
    }

    const width = this.canvas.clientWidth || this.canvas.width;
    const height = this.canvas.clientHeight || this.canvas.height;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderFrame();
  }

  updateAtmosphere(delta) {
    this.clouds.forEach((cloud) => {
      cloud.position.x += cloud.userData.drift * delta;
      if (cloud.position.x > 290) {
        cloud.position.x = -290;
      }
    });
  }
}

