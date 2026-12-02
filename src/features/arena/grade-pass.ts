import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

/**
 * Final colour grade, applied after tone mapping: a gentle contrast curve and vignette, red/blue
 * fringes that grow with the camera's trauma on heavy blows, and a drained, harder image during the
 * knockout slow motion. One full-screen pass with three texture reads.
 */
export function createGradePass(): ShaderPass {
  return new ShaderPass({
    name: 'ArenaGrade',
    uniforms: {
      tDiffuse: { value: null },
      aspect: { value: 16 / 9 },
      impact: { value: 0 },
      knockout: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float aspect;
      uniform float impact;
      uniform float knockout;
      varying vec2 vUv;
      void main() {
        vec2 centre = vUv - 0.5;
        vec2 shift = centre * impact * 0.014;
        vec3 color = vec3(texture2D(tDiffuse, vUv + shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - shift).b);
        color = clamp(color, 0.0, 1.0);
        color = mix(color, color * color * (3.0 - 2.0 * color), 0.22 + knockout * 0.4);
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = mix(color, vec3(luma) * vec3(1.06, 0.98, 0.9), knockout * 0.7);
        float edge = length(centre * vec2(min(aspect, 2.0), 1.0)) * 1.25;
        color *= 1.0 - smoothstep(0.4, 1.15, edge) * (0.5 + knockout * 0.3);
        gl_FragColor = vec4(color, 1.0);
      }`,
  })
}
