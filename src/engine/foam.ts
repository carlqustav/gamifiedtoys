// EPP foam, the stuff MODU's blocks are moulded from: a satin surface of fine
// fused beads, with a soft sheen where it turns from the light, not a flat
// matte paint. The beads are a bump in the shader, from 3D noise over the
// part's own coordinates (cm), so they sit still on the part as it moves and
// need no UVs; their slope is taken there too and turned into view space.
// They fade out when a bead is smaller than a pixel or so: no shimmer on a
// part seen from afar.
import { MeshPhysicalMaterial, type MeshPhysicalMaterialParameters, type WebGLProgramParametersWithUniforms } from 'three'

/** Bead size (cm) and how much they tilt the surface. */
const BEAD = 0.42
const GRAIN = 0.09

const PARS = /* glsl */ `
varying vec3 vFoamP;
float foamHash( vec3 p ) {
	p = fract( p * 0.3183099 + 0.1 );
	p *= 17.0;
	return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float foamNoise( vec3 x ) {
	vec3 i = floor( x );
	vec3 f = fract( x );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( foamHash( i ), foamHash( i + vec3( 1, 0, 0 ) ), f.x ),
	                 mix( foamHash( i + vec3( 0, 1, 0 ) ), foamHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
	            mix( mix( foamHash( i + vec3( 0, 0, 1 ) ), foamHash( i + vec3( 1, 0, 1 ) ), f.x ),
	                 mix( foamHash( i + vec3( 0, 1, 1 ) ), foamHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float foamHeight( vec3 q ) {
	// Two octaves: beads, and the odd larger dimple between them.
	return foamNoise( q ) + 0.4 * foamNoise( q * 0.41 + 11.0 );
}
varying vec3 vFoamX;
varying vec3 vFoamY;
varying vec3 vFoamZ;
`

const BUMP = /* glsl */ `
{
	vec3 q = vFoamP / ${BEAD.toFixed(3)};
	// Slope of the height field in the part's own space, then in view space.
	const float e = 0.2;
	float h = foamHeight( q );
	vec3 g = vec3( foamHeight( q + vec3( e, 0, 0 ) ), foamHeight( q + vec3( 0, e, 0 ) ), foamHeight( q + vec3( 0, 0, e ) ) ) - h;
	vec3 gv = ( g.x * vFoamX + g.y * vFoamY + g.z * vFoamZ ) / e;
	// Pixel footprint in beads: past about one, let the grain go.
	float px = length( fwidth( q ) );
	float fade = 1.0 - smoothstep( 0.35, 0.9, px );
	normal = normalize( normal - ${GRAIN.toFixed(3)} * fade * ( gv - dot( gv, normal ) * normal ) );
}
`

/** Hook the bead grain into a material's shader (see onBeforeCompile). */
export function addFoamGrain(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader =
    'varying vec3 vFoamP;\nvarying vec3 vFoamX;\nvarying vec3 vFoamY;\nvarying vec3 vFoamZ;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      // The part's axes in view space: the slope of the grain turns with the part.
      '#include <begin_vertex>\n\tvFoamP = transformed;\n\tvFoamX = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );\n\tvFoamY = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );\n\tvFoamZ = normalize( normalMatrix * vec3( 0.0, 0.0, 1.0 ) );',
    )
  shader.fragmentShader = PARS + shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP)
}

/** Foam: satin, beaded, with a pale sheen at grazing angles. */
export function foamMaterial(params: MeshPhysicalMaterialParameters = {}): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    roughness: 0.78,
    metalness: 0,
    specularIntensity: 0.55,
    sheen: 0.45,
    sheenRoughness: 0.5,
    sheenColor: '#ffffff',
    envMapIntensity: 0.9,
    ...params,
  })
  m.onBeforeCompile = addFoamGrain
  m.customProgramCacheKey = () => 'foam-grain'
  return m
}
