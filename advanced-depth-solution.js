// Advanced depth sorting solution for Three.js point clouds
// This provides multiple approaches for handling depth rendering issues

// Solution 1: Custom depth shader with gl_FragDepth
function createAdvancedDepthMaterial() {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false, // We'll handle depth manually
        vertexColors: true,
        blending: THREE.NormalBlending,
        uniforms: {
            pointScale: { value: window.innerHeight / 2.0 },
            baseSize: { value: 1.0 },
            pixelRatio: { value: window.devicePixelRatio || 1 },
            cameraNear: { value: 1.0 },
            cameraFar: { value: 10000.0 }
        },
        vertexShader: `
            attribute float size;
            uniform float pixelRatio;
            uniform float cameraNear;
            uniform float cameraFar;
            varying vec3 vColor;
            varying float vDepth;
            
            void main() {
                vColor = color;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                
                // Store the view-space depth for fragment shader
                vDepth = -mvPosition.z;
                
                gl_PointSize = (size) * (300.0 / -mvPosition.z);
                gl_PointSize *= pixelRatio;
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            #extension GL_EXT_frag_depth : enable
            
            varying vec3 vColor;
            varying float vDepth;
            uniform float cameraNear;
            uniform float cameraFar;
            
            void main() {
                vec2 coord = gl_PointCoord - vec2(0.5);
                float r = length(coord);
                
                float outerRadius = 0.5;
                float innerRadius = 0.35;
                
                if (r > outerRadius) discard;
                
                // Calculate custom depth based on the spherical shape
                // This creates a proper 3D sphere illusion
                float z = sqrt(max(0.0, outerRadius * outerRadius - r * r));
                
                // Adjust the depth slightly forward for the spherical effect
                float adjustedDepth = vDepth - z * 50.0; // Adjust multiplier as needed
                
                // Convert to normalized device coordinates depth
                float normalizedDepth = (adjustedDepth - cameraNear) / (cameraFar - cameraNear);
                normalizedDepth = clamp(normalizedDepth, 0.0, 1.0);
                
                #ifdef GL_EXT_frag_depth
                    gl_FragDepthEXT = normalizedDepth;
                #endif
                
                float alpha = smoothstep(outerRadius, innerRadius, r);
                alpha *= 0.8;
                
                gl_FragColor = vec4(vColor, alpha);
            }
        `
    });
}

// Solution 2: Sorted rendering approach
function createSortedPointCloud(positions, colors, sizes, camera) {
    const N = positions.length / 3;
    const indices = new Array(N);
    
    for (let i = 0; i < N; i++) {
        indices[i] = i;
    }
    
    // Sort points back-to-front for proper alpha blending
    function sortPoints() {
        const cameraPosition = camera.position;
        
        indices.sort((a, b) => {
            const ax = positions[a * 3];
            const ay = positions[a * 3 + 1];
            const az = positions[a * 3 + 2];
            
            const bx = positions[b * 3];
            const by = positions[b * 3 + 1];
            const bz = positions[b * 3 + 2];
            
            const distA = (ax - cameraPosition.x) ** 2 + 
                         (ay - cameraPosition.y) ** 2 + 
                         (az - cameraPosition.z) ** 2;
            const distB = (bx - cameraPosition.x) ** 2 + 
                         (by - cameraPosition.y) ** 2 + 
                         (bz - cameraPosition.z) ** 2;
            
            return distB - distA; // Back to front
        });
        
        // Reorder buffers based on sorted indices
        const sortedPositions = new Float32Array(N * 3);
        const sortedColors = new Float32Array(N * 3);
        const sortedSizes = new Float32Array(N);
        
        for (let i = 0; i < N; i++) {
            const originalIndex = indices[i];
            sortedPositions[i * 3] = positions[originalIndex * 3];
            sortedPositions[i * 3 + 1] = positions[originalIndex * 3 + 1];
            sortedPositions[i * 3 + 2] = positions[originalIndex * 3 + 2];
            
            sortedColors[i * 3] = colors[originalIndex * 3];
            sortedColors[i * 3 + 1] = colors[originalIndex * 3 + 1];
            sortedColors[i * 3 + 2] = colors[originalIndex * 3 + 2];
            
            sortedSizes[i] = sizes[originalIndex];
        }
        
        return {
            positions: sortedPositions,
            colors: sortedColors,
            sizes: sortedSizes
        };
    }
    
    return { sortPoints };
}

// Solution 3: LOD (Level of Detail) approach for performance
function createLODPointCloud(positions, colors, sizes, camera) {
    const N = positions.length / 3;
    const lodLevels = [
        { distance: 500, pointSize: 1.0, density: 1.0 },
        { distance: 1000, pointSize: 0.8, density: 0.5 },
        { distance: 2000, pointSize: 0.6, density: 0.25 },
        { distance: Infinity, pointSize: 0.4, density: 0.1 }
    ];
    
    function getLODLevel(distance) {
        for (let i = 0; i < lodLevels.length; i++) {
            if (distance < lodLevels[i].distance) {
                return lodLevels[i];
            }
        }
        return lodLevels[lodLevels.length - 1];
    }
    
    function updateLOD() {
        const cameraPosition = camera.position;
        const centerDistance = cameraPosition.length();
        const lod = getLODLevel(centerDistance);
        
        // Update material uniforms based on LOD
        return {
            pointSize: lod.pointSize,
            density: lod.density
        };
    }
    
    return { updateLOD };
}

// Usage example:
/*
// Basic depth fix (recommended first approach):
// Just change depthWrite: true in your material

// Advanced depth with spherical shape:
const advancedMaterial = createAdvancedDepthMaterial();
advancedMaterial.uniforms.cameraNear.value = camera.near;
advancedMaterial.uniforms.cameraFar.value = camera.far;

// Sorted rendering (CPU intensive, use sparingly):
const sortedCloud = createSortedPointCloud(positions, colors, sizes, camera);
// Call sortedCloud.sortPoints() periodically when camera moves significantly

// LOD system for performance:
const lodSystem = createLODPointCloud(positions, colors, sizes, camera);
// In animation loop: const lod = lodSystem.updateLOD();
*/