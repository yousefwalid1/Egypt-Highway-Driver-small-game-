import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HighwayDefinition } from '../types/world';
import { TimeOfDayMode } from '../types/game';

const _daySkyTop = new THREE.Color();
const _dayHorizon = new THREE.Color();
const _dayFog = new THREE.Color();
const _daySun = new THREE.Color();

const _sunsetSkyTop = new THREE.Color('#2c3e6b');
const _sunsetHorizon = new THREE.Color('#f08a4b');
const _sunsetFog = new THREE.Color('#d47b4a');
const _sunsetSun = new THREE.Color('#ff9d5c');

const _nightSkyTop = new THREE.Color('#070d1a');
const _nightHorizon = new THREE.Color('#13233d');
const _nightFog = new THREE.Color('#0d1729');
const _nightSun = new THREE.Color('#7aa2d4');

const _sandFog = new THREE.Color('#d49e59');
const _sandHorizon = new THREE.Color('#d9a868');
const _tmpColor = new THREE.Color();

export class LightingAndSky {
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private envTexture: THREE.Texture | null = null;
  private sunDir = new THREE.Vector3(0.4, 0.75, 0.5).normalize();
  private highway!: HighwayDefinition;
  private scene: THREE.Scene;
  private fogRef: THREE.FogExp2;
  private bgColor = new THREE.Color();
  private stormBlend = 0;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    highway: HighwayDefinition,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.highway = highway;

    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = this.envTexture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x88b4e0, 0xc7a47a, 0.78);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(highway.sunColor, 1.85);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    const skyGeo = new THREE.SphereGeometry(480, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(highway.skyTopColor) },
        horizonColor: { value: new THREE.Color(highway.skyHorizonColor) },
        sunDir: { value: this.sunDir.clone() },
        sunColor: { value: new THREE.Color(highway.sunColor) },
        nightAmt: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float nightAmt;
        uniform float time;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          float horizonBand = pow(1.0 - h, 4.4);
          vec3 midSky = mix(topColor, mix(vec3(0.58, 0.74, 0.89), vec3(0.08, 0.14, 0.25), nightAmt), 0.45);
          vec3 sky = mix(topColor, midSky, smoothstep(0.6, 0.14, h));
          sky = mix(sky, horizonColor, horizonBand);

          // Procedural desert clouds
          if (dir.y > 0.04) {
            vec2 uv = dir.xz / (dir.y + 0.24) * 1.25 + vec2(time * 0.006, time * 0.002);
            float n = noise(uv * 1.5) * 0.62 + noise(uv * 3.4) * 0.28 + noise(uv * 7.2) * 0.10;
            float cloudMask = smoothstep(0.56, 0.84, n) * smoothstep(0.05, 0.26, dir.y) * 0.55;
            vec3 cloudCol = mix(vec3(0.99, 0.98, 0.96), vec3(0.18, 0.24, 0.36), nightAmt * 0.85);
            sky = mix(sky, cloudCol, cloudMask);
          }

          // Subtle stars at night
          if (nightAmt > 0.25 && dir.y > 0.12) {
            float starVal = hash(floor(dir.xz / max(0.12, dir.y) * 110.0));
            float star = step(0.9965, starVal) * smoothstep(0.15, 0.45, dir.y) * nightAmt;
            sky += vec3(0.85, 0.92, 1.0) * star * 0.85;
          }

          // Solar / lunar glow
          float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
          sky += sunColor * pow(sunAmt, 26.0) * (0.28 - nightAmt * 0.14);
          sky += sunColor * pow(sunAmt, 400.0) * 0.95;

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    scene.add(this.skyDome);

    this.fogRef = new THREE.FogExp2(highway.fogColor, highway.fogDensity);
    scene.fog = this.fogRef;
    scene.background = this.bgColor;
    this.applyHighwayTheme(scene, highway);
  }

  public applyHighwayTheme(scene: THREE.Scene, highway: HighwayDefinition): void {
    this.highway = highway;
    _daySkyTop.set(highway.skyTopColor);
    _dayHorizon.set(highway.skyHorizonColor);
    _dayFog.set(highway.fogColor);
    _daySun.set(highway.sunColor);

    this.fogRef.color.copy(_dayFog);
    this.fogRef.density = highway.fogDensity;
    this.bgColor.copy(_dayFog);
    scene.fog = this.fogRef;
    scene.background = this.bgColor;
  }

  public update(
    playerPos: THREE.Vector3,
    elapsedSec: number,
    dt: number,
    timeMode: TimeOfDayMode,
    sandstormActive: boolean,
  ): 'Day' | 'Sunset' | 'Night' {
    this.skyDome.position.copy(playerPos);
    this.skyMat.uniforms.time.value = elapsedSec;

    // Resolve normalized day cycle phase (0 = Day, 0.45 = Sunset, 0.72 = Night, 1.0 = Day)
    let cycle = 0.08;
    if (timeMode === 'day') cycle = 0.08;
    else if (timeMode === 'sunset') cycle = 0.46;
    else if (timeMode === 'night') cycle = 0.74;
    else {
      // Smooth 180-second full Egyptian Day -> Sunset -> Night -> Day cycle
      cycle = (elapsedSec / 180) % 1;
    }

    // Compute blend weights for Day / Sunset / Night
    let sunsetW = 0;
    let nightW = 0;
    let elevDeg = this.highway.sunElevationDeg;

    if (cycle < 0.35) {
      sunsetW = 0;
      nightW = 0;
      elevDeg = this.highway.sunElevationDeg;
    } else if (cycle < 0.52) {
      sunsetW = THREE.MathUtils.smoothstep(cycle, 0.35, 0.48);
      nightW = 0;
      elevDeg = THREE.MathUtils.lerp(this.highway.sunElevationDeg, 10, sunsetW);
    } else if (cycle < 0.68) {
      const t = THREE.MathUtils.smoothstep(cycle, 0.52, 0.66);
      sunsetW = 1 - t;
      nightW = t;
      elevDeg = THREE.MathUtils.lerp(10, 26, t);
    } else if (cycle < 0.86) {
      sunsetW = 0;
      nightW = 1;
      elevDeg = 28;
    } else {
      const t = THREE.MathUtils.smoothstep(cycle, 0.86, 1.0);
      sunsetW = Math.sin(t * Math.PI) * 0.55;
      nightW = 1 - t;
      elevDeg = THREE.MathUtils.lerp(14, this.highway.sunElevationDeg, t);
    }

    const stormTarget = sandstormActive ? 1 : 0;
    this.stormBlend = THREE.MathUtils.damp(this.stormBlend, stormTarget, 1.5, dt);

    const elev = THREE.MathUtils.degToRad(elevDeg);
    const azim = THREE.MathUtils.degToRad(this.highway.sunAzimuthDeg + sunsetW * 24);
    this.sunDir.set(
      Math.cos(elev) * Math.sin(azim),
      Math.sin(elev),
      Math.cos(elev) * Math.cos(azim),
    ).normalize();

    // Sky colors
    _tmpColor.copy(_daySkyTop).lerp(_sunsetSkyTop, sunsetW).lerp(_nightSkyTop, nightW);
    if (this.stormBlend > 0.01) _tmpColor.lerp(_sandHorizon, this.stormBlend * 0.65);
    this.skyMat.uniforms.topColor.value.copy(_tmpColor);

    _tmpColor.copy(_dayHorizon).lerp(_sunsetHorizon, sunsetW).lerp(_nightHorizon, nightW);
    if (this.stormBlend > 0.01) _tmpColor.lerp(_sandHorizon, this.stormBlend * 0.82);
    this.skyMat.uniforms.horizonColor.value.copy(_tmpColor);

    _tmpColor.copy(_daySun).lerp(_sunsetSun, sunsetW).lerp(_nightSun, nightW);
    this.skyMat.uniforms.sunColor.value.copy(_tmpColor);
    this.skyMat.uniforms.sunDir.value.copy(this.sunDir);
    this.skyMat.uniforms.nightAmt.value = nightW;

    // Lights
    this.sunLight.color.copy(_tmpColor);
    this.sunLight.intensity =
      THREE.MathUtils.lerp(1.85, 0.65, nightW) * (1 - this.stormBlend * 0.45);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.78, 0.36, nightW);
    this.hemiLight.color.copy(this.skyMat.uniforms.topColor.value);
    this.hemiLight.groundColor
      .set(this.highway.sandColor)
      .lerp(_nightFog, nightW * 0.72);

    // Fog + Background
    _tmpColor.copy(_dayFog).lerp(_sunsetFog, sunsetW).lerp(_nightFog, nightW);
    if (this.stormBlend > 0.01) _tmpColor.lerp(_sandFog, this.stormBlend * 0.85);
    this.fogRef.color.copy(_tmpColor);
    this.fogRef.density =
      this.highway.fogDensity * (1 + nightW * 0.15) + this.stormBlend * 0.0075;
    this.bgColor.copy(_tmpColor);

    // Keep shadow frustum anchored on player's car
    this.sunLight.target.position.set(playerPos.x, 0, playerPos.z + 12);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(this.sunDir, 72);

    if (nightW > 0.45) return 'Night';
    if (sunsetW > 0.32) return 'Sunset';
    return 'Day';
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.envTexture?.dispose();
  }
}
