import * as T from "./vendor/three/three.module.min.js";

const surface = (color, roughness = .72) => new T.MeshStandardMaterial({ color, roughness });

function addMesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function bevelBox(width, height, depth, radius = .045) {
  const x = width / 2 - radius;
  const y = height / 2 - radius;
  const shape = new T.Shape();
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: depth - 2 * radius, bevelThickness: radius, bevelSize: radius, bevelSegments: 2,
  });
  return geometry.translate(0, 0, -depth / 2 + radius);
}

function wranglerFace(car) {
  const windshield = new T.Group();
  windshield.position.set(.602, 1.34, 0);
  windshield.rotation.z = .10;
  car.add(windshield);
  const eyes = new T.Group();
  windshield.add(eyes);
  const whites = new T.MeshBasicMaterial({ color: "#fff2ce" });
  const ink = new T.MeshBasicMaterial({ color: "#211b18" });
  const iris = new T.MeshBasicMaterial({ color: "#8d572d" });
  const sphere = new T.SphereGeometry(1, 16, 10);
  const browGeometry = bevelBox(.041, .033, .25, .010);
  const pupils = [];
  const brows = [];
  for (const side of [-1, 1]) {
    const z = side * .222;
    const eye = new T.Group();
    eye.position.set(.012, 0, z);
    eyes.add(eye);
    addMesh(eye, sphere, ink).scale.set(.038, .184, .207);
    addMesh(eye, sphere, whites, .025, 0).scale.set(.051, .155, .181);
    const pupil = new T.Group();
    pupil.position.set(.068, .010, .025);
    eye.add(pupil);
    addMesh(pupil, sphere, iris).scale.set(.021, .091, .082);
    addMesh(pupil, sphere, ink, .014).scale.set(.016, .060, .052);
    addMesh(pupil, sphere, whites, .028, .032, .023).scale.set(.009, .021, .017);
    brows.push(addMesh(windshield, browGeometry, ink, .056, .161, z));
    pupils.push(pupil);
  }

  const mouth = new T.Group();
  mouth.position.set(1.77, .70, 0);
  mouth.rotation.y = Math.PI / 2;
  car.add(mouth);
  const grin = new T.Group();
  mouth.add(grin);
  const smileShape = new T.Shape();
  smileShape.moveTo(-.275, .07);
  smileShape.quadraticCurveTo(0, -.03, .275, .07);
  smileShape.bezierCurveTo(.19, -.22, -.19, -.22, -.275, .07);
  addMesh(grin, new T.ShapeGeometry(smileShape), ink);
  const toothShape = new T.Shape();
  toothShape.moveTo(-.239, .05);
  toothShape.quadraticCurveTo(0, -.04, .239, .05);
  toothShape.bezierCurveTo(.15, -.09, -.15, -.09, -.239, .05);
  addMesh(grin, new T.ShapeGeometry(toothShape), whites, 0, 0, .003);
  const gasp = addMesh(mouth, new T.CircleGeometry(.107, 22), ink, 0, -.015, .001);
  gasp.scale.y = 1.3;
  const tongue = addMesh(gasp, new T.CircleGeometry(.064, 16), new T.MeshBasicMaterial({ color: "#db6653" }), 0, -.032, .002);
  tongue.scale.y = .45;
  return { eyes, pupils, brows, grin, gasp };
}

function wrangler() {
  const car = new T.Group();
  const paint = new T.MeshPhysicalMaterial({ color: "#465247", roughness: .48, metalness: .18, clearcoat: .42 });
  const trim = surface("#282c28");
  const rubber = surface("#232623", .95);
  const metal = surface("#626760", .52);
  const glass = new T.MeshPhysicalMaterial({ color: "#27353a", roughness: .24, clearcoat: .8 });
  const light = new T.MeshStandardMaterial({ color: "#fff1bd", emissive: "#c7843b", emissiveIntensity: .28 });
  const tail = surface("#943b2b", .36);
  const recovery = surface("#b84830", .57);
  const amber = surface("#dc953e", .38);
  const box = (w, h, d, material, x, y, z, radius = .04) =>
    addMesh(car, bevelBox(w, h, d, radius), material, x, y, z);

  box(2.94, .36, 1.16, trim, 0, .51, 0);
  box(3.21, .5, 1.21, paint, 0, .81, 0);
  box(1.05, .18, 1.12, paint, 1.06, 1.13, 0);
  box(2.12, .53, 1.12, paint, -.53, 1.34, 0);
  box(2.15, .12, 1.16, trim, -.54, 1.63, 0);
  box(.09, .43, .99, glass, .557, 1.34, 0, .02).rotation.z = .10;
  box(3.30, .11, 1.33, trim, 0, .56, 0, .035);
  box(.22, .2, 1.38, trim, 1.64, .62, 0);
  box(.22, .18, 1.29, trim, -1.60, .62, 0);
  box(.07, .36, .86, paint, 1.62, .96, 0, .02);
  box(.18, .12, .43, trim, 1.70, .52, 0, .022);
  box(.09, .060, .32, metal, 1.806, .52, 0, .013);
  box(.045, .023, .26, trim, 1.859, .522, 0, .007);
  const towLoop = new T.TorusGeometry(.051, .017, 8, 15).rotateY(Math.PI / 2);

  for (let i = -3; i <= 3; i++) {
    box(.034, .25, .043, trim, 1.668, .985, i * .083, .009);
  }
  for (const z of [-.46, .46]) {
    const lampGeometry = new T.CylinderGeometry(.104, .104, .028, 20).rotateZ(Math.PI / 2);
    addMesh(car, lampGeometry, light, 1.664, 1.003, z);
    addMesh(car, towLoop, recovery, 1.79, .545, z);
    box(.111, .049, .026, amber, 1.39, .87, Math.sign(z) * .626, .010);
    box(.075, .14, .14, tail, -1.62, .97, z, .015);
    box(.16, .11, .13, trim, .48, 1.2, Math.sign(z) * .69, .02);
  }

  for (const side of [-1, 1]) {
    for (const x of [-1.22, -.59, .05]) {
      box(.49, .32, .031, glass, x, 1.37, side * .566, .013);
    }
    for (const x of [-.90, -.24, .39]) {
      box(.018, .41, .016, trim, x, .88, side * .616, .004);
    }
    for (const x of [-.73, -.05]) {
      box(.13, .037, .025, trim, x, .99, side * .625, .008);
    }
    for (const x of [-.27, .38, 1.36]) {
      box(.071, .051, .026, trim, x, .82, side * .617, .009);
    }
    for (const axle of [-1.05, 1.07]) {
      const arch = new T.TorusGeometry(.435, .076, 7, 18, Math.PI);
      addMesh(car, arch, trim, axle, .37, side * .655);
    }
  }

  const tire = new T.CylinderGeometry(.37, .37, .26, 22).rotateX(Math.PI / 2);
  const rim = new T.CylinderGeometry(.207, .207, .27, 16).rotateX(Math.PI / 2);
  const hub = new T.CylinderGeometry(.074, .074, .024, 10).rotateX(Math.PI / 2);
  const spoke = new T.BoxGeometry(.145, .045, .023);
  const lug = new T.BoxGeometry(.076, .046, .252);
  const wheels = [];
  for (const x of [-1.05, 1.07]) {
    for (const side of [-1, 1]) {
      const wheel = new T.Group();
      wheel.position.set(x, .385, side * .615);
      car.add(wheel);
      addMesh(wheel, tire, rubber);
      addMesh(wheel, rim, trim);
      addMesh(wheel, hub, metal, 0, 0, side * .15);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        addMesh(wheel, spoke, metal, .123 * Math.cos(angle), .123 * Math.sin(angle), side * .145).rotation.z = angle;
      }
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        addMesh(wheel, lug, trim, .368 * Math.cos(angle), .368 * Math.sin(angle)).rotation.z = angle + Math.PI / 2;
      }
      wheels.push(wheel);
    }
  }

  addMesh(car, new T.CylinderGeometry(.33, .33, .23, 24).rotateZ(Math.PI / 2), rubber, -1.73, 1.01, 0);
  addMesh(car, new T.CylinderGeometry(.177, .177, .245, 16).rotateZ(Math.PI / 2), metal, -1.74, 1.01, 0);
  car.traverse((part) => { if (part.isMesh) part.castShadow = true; });
  const face = wranglerFace(car);
  return { car, wheels, face };
}

function noiseTexture(base, grains, repeatX, repeatY) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  context.fillStyle = base;
  context.fillRect(0, 0, 128, 128);
  let seed = 43;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 5400; i++) {
    context.fillStyle = grains[i % grains.length];
    context.fillRect(random() * 128, random() * 128, random() * 2.4 + .4, random() * 1.6 + .4);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

function strudel(textureLoaded) {
  const crust = new T.MeshStandardMaterial({
    color: "#d9a061",
    map: noiseTexture("#a05b23", ["#df9960", "#cf9c64", "#ba7440", "#8f461d"], 2, 1),
    roughness: .89,
  });
  const filling = surface("#cd923f");
  new T.TextureLoader().load("./assets/strudel-cut.webp", (texture) => {
    texture.colorSpace = T.SRGBColorSpace;
    filling.map = texture;
    filling.color.set("#ffffff");
    filling.needsUpdate = true;
    textureLoaded();
  });
  const pastry = new T.Group();
  const roll = addMesh(pastry, new T.CylinderGeometry(.32, .30, .61, 32).rotateX(Math.PI / 2), [crust, filling, crust]);
  roll.scale.set(1.4, .76, 1);
  const flake = new T.SphereGeometry(.044, 6, 4);
  const flour = surface("#f9e9c2");
  for (let i = 0; i < 20; i++) {
    const x = Math.sin(i * 2.37) * .32;
    const z = Math.cos(i * 1.71) * .28;
    const speck = addMesh(pastry, flake, flour, x, .224 * Math.sqrt(1 - (x / .448) ** 2), z);
    speck.scale.set(.55, .07, .32);
  }
  pastry.rotation.y = .3;
  return pastry;
}

export function createRunnerScene(canvas, onTexture) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color("#b5c3b4");
  scene.fog = new T.Fog("#b5c3b4", 19, 39);

  const camera = new T.OrthographicCamera(-8, 8, 3, -3, .1, 55);
  camera.position.set(8.7, 4.7, 15);
  camera.lookAt(0, .77, 0);
  scene.add(new T.HemisphereLight("#f4f3e5", "#9d8070", 2));
  const sun = new T.DirectionalLight("#fff1d2", 2.4);
  sun.position.set(-5, 9, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 8, bottom: -7, far: 30 });
  sun.shadow.bias = -.0005;
  scene.add(sun);

  const field = addMesh(scene, new T.PlaneGeometry(160, 160), surface("#7e8865"), 0, -.024, 0);
  field.rotation.x = -Math.PI / 2;
  const roadTexture = noiseTexture("#a68666", ["#86725d", "#ac9177", "#c5a285", "#9b886d"], 12, 1);
  const road = addMesh(scene, new T.PlaneGeometry(42, 4.3), new T.MeshStandardMaterial({ map: roadTexture }), 0, 0, .12);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  const stones = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), surface("#a18a69"), 48);
  stones.frustumCulled = false;
  scene.add(stones);
  const stone = new T.Object3D();

  const hill = new T.SphereGeometry(1, 20, 10);
  const hills = [surface("#77836a"), surface("#929b81"), surface("#64755c")];
  for (let i = 0; i < 7; i++) {
    const mound = addMesh(scene, hill, hills[i % hills.length], -23 + i * 7.3, -.35, -8 - (i % 3) * 2.8);
    mound.scale.set(6.7, 1.35 + (i % 4) * .45, 4);
  }
  const fir = new T.ConeGeometry(.42, 1.16, 8);
  const trunk = new T.CylinderGeometry(.065, .087, .65, 6);
  const bark = surface("#625344");
  for (let i = 0; i < 24; i++) {
    const x = -24 + i * 2.05;
    const z = -4.4 - Math.sin(i * 1.63) * 1.5;
    const y = .8 + Math.cos(i * 7.1) * .22;
    addMesh(scene, trunk, bark, x, .31, z);
    const tree = addMesh(scene, fir, hills[i % hills.length], x, y, z);
    tree.scale.set(.9, 1 + (i % 4) * .15, .9);
  }

  const { car, wheels, face } = wrangler();
  scene.add(car);
  const puddleShape = new T.Shape();
  puddleShape.moveTo(-.88, 0);
  puddleShape.bezierCurveTo(-.97, -.53, .2, -.75, .57, -.52);
  puddleShape.bezierCurveTo(1.06, -.46, .95, .19, .5, .42);
  puddleShape.bezierCurveTo(.28, .63, -.8, .37, -.88, 0);
  const puddle = addMesh(scene, new T.ShapeGeometry(puddleShape, 12), new T.MeshPhysicalMaterial({
    color: "#545f57", roughness: .21, clearcoat: 1, clearcoatRoughness: .19,
  }), 0, .011, .2);
  puddle.rotation.x = -Math.PI / 2;
  puddle.receiveShadow = true;
  const reflection = addMesh(scene, new T.PlaneGeometry(.76, .035), new T.MeshBasicMaterial({ color: "#b7c3af" }), 0, .02, .38);
  reflection.rotation.x = -Math.PI / 2;

  const pastry = strudel(onTexture);
  scene.add(pastry);
  const crumbGeometry = new T.IcosahedronGeometry(.06, 0);
  const crumbMaterial = new T.MeshBasicMaterial({ color: "#f7d185" });
  const crumbs = Array.from({ length: 10 }, () => addMesh(scene, crumbGeometry, crumbMaterial));
  const world = (x) => (x - 360) * .02;

  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    const halfWidth = 8.15;
    const halfHeight = halfWidth * canvas.clientHeight / Math.max(1, canvas.clientWidth);
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }

  function draw({ jeepX, obstacleX, jumpHeight, velocity, travel, pastryTaken, mood, pickupTravel, idleBlink }) {
    const jumping = jumpHeight > 0;
    const soggy = mood === "soggy";
    car.position.set(world(jeepX), jumpHeight * .02, .23);
    car.rotation.z = jumping ? T.MathUtils.clamp(velocity / 1300, -.25, .26) : soggy ? -.13 : Math.sin(travel * .045) * .025;
    car.scale.set(jumping ? .99 : 1, jumping ? 1 + .16 * Math.min(jumpHeight / 90, 1) : soggy ? .80 : 1, 1);
    const excited = jumping || mood === "snack";
    const blinking = idleBlink || (!jumping && !soggy && travel % 625 > 602);
    face.eyes.scale.y = blinking ? .09 : excited ? 1.10 : soggy ? .82 : 1;
    face.pupils.forEach((pupil) => {
      pupil.position.y = soggy ? -.024 : jumping ? .036 : .011;
      pupil.position.z = .036 + .026 * Math.sin(travel * .014);
    });
    face.brows.forEach((brow, index) => {
      const side = index ? 1 : -1;
      brow.position.y = excited ? .205 : soggy ? .144 : .161 + index * .026;
      brow.rotation.x = side * (excited ? -.10 : soggy ? .33 : .20);
    });
    face.grin.visible = !soggy;
    face.grin.scale.y = mood === "snack" ? 1.55 : 1.16;
    face.gasp.visible = soggy;
    wheels.forEach((wheel) => { wheel.rotation.z = -travel * .052; });
    roadTexture.offset.x = (travel * .0057) % 1;
    for (let i = 0; i < stones.count; i++) {
      const x = ((i * 3.65 - travel * .02) % 25 + 25) % 25 - 12.5;
      stone.position.set(x, .033, 1.93 * Math.sin(i * 3.81));
      stone.rotation.y = i * 1.53;
      stone.scale.set(.05 + .03 * (i % 3), .034, .065);
      stone.updateMatrix();
      stones.setMatrixAt(i, stone.matrix);
    }
    stones.instanceMatrix.needsUpdate = true;
    puddle.position.x = world(obstacleX + 24);
    reflection.position.x = puddle.position.x + .14;
    pastry.position.set(puddle.position.x, 1.79 + Math.sin(travel * .018) * .08, .23);
    pastry.rotation.y = .3 + travel * .013;
    pastry.visible = !pastryTaken;
    const burst = (travel - pickupTravel) / 170;
    crumbs.forEach((crumb, index) => {
      crumb.visible = burst >= 0 && burst < 1;
      if (crumb.visible) {
        const angle = index * Math.PI / 5;
        const spread = .3 + burst * 1.2;
        crumb.position.set(world(jeepX) + Math.cos(angle) * spread, 1.65 + Math.sin(angle) * spread - burst ** 2, .65);
        crumb.scale.setScalar(1 - burst);
      }
    });
    renderer.render(scene, camera);
  }

  return { resize, draw };
}
