// assume three.js is loaded and you have a scene/camera/renderer
// create 1_000_000 points (example)
const N = 1_000_000;
const positions = new Float32Array(N * 3);
const colors = new Float32Array(N * 3);
const sizes = new Float32Array(N); // optional per-point size

// fill positions/colors/sizes (example: random scatter)
for (let i = 0; i < N; i++) {
  const x = (Math.random() - 0.5) * 200;
  const y = (Math.random() - 0.5) * 200;
  const z = (Math.random() - 0.5) * 200;
  positions[3 * i] = x;
  positions[3 * i + 1] = y;
  positions[3 * i + 2] = z;

  // color
  colors[3 * i] = Math.random();
  colors[3 * i + 1] = Math.random();
  colors[3 * i + 2] = Math.random();

  sizes[i] = 2.0; // world-space or base size (we'll convert to screen)
}

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.StaticDrawUsage));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.StaticDrawUsage));
geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.StaticDrawUsage));
geometry.computeBoundingSphere();

const material = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: true,
  depthWrite: true, // Enable depth writing for correct z-sorting
  vertexColors: true,
  blending: THREE.NormalBlending, // Better blending for transparent points
  uniforms: {
    pointScale: { value: window.innerHeight / 2.0 }, // tweak for pixel sizing
    baseSize: { value: 1.0 }, // optional global scale
    pixelRatio: { value: window.devicePixelRatio || 1 }
  },
  vertexShader: `
    attribute float size;
    varying vec3 vColor;
    void main() {
      vColor = color;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      // convert a world size to pixels: this is a typical approximation
      // gl_PointSize is in pixels
      uniform float pixelRatio;
      // compute size attenuation: scale by perspective (you can tune)
      gl_PointSize = (size) * ( (300.0 / -mvPosition.z) ); // 300 is a focal-length-like factor; tweak or replace with uniform
      // account for devicePixelRatio:
      gl_PointSize *= (pixelRatio);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    void main() {
      // make circular disc: gl_PointCoord from 0..1 across the point
      vec2 coord = gl_PointCoord - vec2(0.5);
      float r = length(coord);
      
      // Improved circular boundary with smoother falloff
      float outerRadius = 0.5;
      float innerRadius = 0.35;
      
      // Discard pixels outside the circle completely
      if (r > outerRadius) discard;
      
      // Create smooth alpha transition from inner to outer radius
      float alpha = smoothstep(outerRadius, innerRadius, r);
      
      // Apply additional alpha for better depth blending
      alpha *= 0.8;
      
      gl_FragColor = vec4(vColor, alpha);
    }
  `
});

// Important: expose pixelRatio uniform to shader (above used inline pixelRatio variable in vertex shader; better to reference uniform)
material.uniforms.pixelRatio = { value: window.devicePixelRatio || 1 };

// create Points once
const points = new THREE.Points(geometry, material);
scene.add(points);

// rotation like 3D scatter: either rotate the points or orbit the camera
// e.g. use OrbitControls or do points.rotation.y += 0.01 in animation.

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  material.uniforms.pointScale.value = window.innerHeight / 2;
  material.uniforms.pixelRatio.value = window.devicePixelRatio || 1;
}

window.addEventListener('resize', onWindowResize);
