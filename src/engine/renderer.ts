import type { PaintState } from '../core/state';
import type { BuiltArtwork } from '../core/types';
import { getAtmosphere } from '../materials/atmospheres';
import {
  LAYER_FRAGMENT_SHADER,
  OVERLAY_EFFECTS_FRAGMENT_SHADER,
  PAPER_FRAGMENT_SHADER,
  SHARED_VERTEX_SHADER,
} from '../materials/shaders';
import type { RippleState } from '../modes/flujoMode';
import type { Camera2D } from './camera';
import { computeLayerParallax } from './parallax';

const STATE_TEX_WIDTH = 512;
const STATE_TEX_HEIGHT = 3;
const BRUMA_RADIUS = 0.19;

interface LayerGpuTextures {
  readonly index: number;
  readonly parallax: number;
  readonly idMapTex: WebGLTexture;
  readonly linesTex: WebGLTexture;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('No se pudo crear el shader WebGL2.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Error desconocido';
    gl.deleteShader(shader);
    throw new Error(`Error compilando shader: ${info}`);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSrc: string,
  fragmentSrc: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSrc);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('No se pudo crear el programa WebGL2.');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? 'Error desconocido';
    gl.deleteProgram(program);
    throw new Error(`Error enlazando programa WebGL2: ${info}`);
  }
  return program;
}

export class WebGL2PaintRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly paperProgram: WebGLProgram;
  private readonly layerProgram: WebGLProgram;
  private readonly effectsProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly stateTex: WebGLTexture;
  private readonly stateData: Float32Array;
  private readonly layerTextures: LayerGpuTextures[] = [];

  private artworkAspect = 1.6;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;

  private readonly paperUniforms: {
    viewport: WebGLUniformLocation | null;
    artworkAspect: WebGLUniformLocation | null;
    camera: WebGLUniformLocation | null;
    exportMode: WebGLUniformLocation | null;
    deskColor: WebGLUniformLocation | null;
    paperColor: WebGLUniformLocation | null;
  };

  private readonly layerUniforms: {
    viewport: WebGLUniformLocation | null;
    artworkAspect: WebGLUniformLocation | null;
    camera: WebGLUniformLocation | null;
    pointerUv: WebGLUniformLocation | null;
    parallaxOffset: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    reducedMotion: WebGLUniformLocation | null;
    layerMode: WebGLUniformLocation | null;
    layerIndex: WebGLUniformLocation | null;
    paperColor: WebGLUniformLocation | null;
    lineColor: WebGLUniformLocation | null;
    atmTint: WebGLUniformLocation | null;
    atmParams: WebGLUniformLocation | null;
    brumaActive: WebGLUniformLocation | null;
    brumaRadius: WebGLUniformLocation | null;
    idMap: WebGLUniformLocation | null;
    linesTex: WebGLUniformLocation | null;
    regionState: WebGLUniformLocation | null;
    accentColors: WebGLUniformLocation | null;
  };

  private readonly effectsUniforms: {
    viewport: WebGLUniformLocation | null;
    artworkAspect: WebGLUniformLocation | null;
    camera: WebGLUniformLocation | null;
    pointerUv: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    reducedMotion: WebGLUniformLocation | null;
    paperColor: WebGLUniformLocation | null;
    brumaActive: WebGLUniformLocation | null;
    brumaRadius: WebGLUniformLocation | null;
    rippleActive: WebGLUniformLocation | null;
    rippleOrigin: WebGLUniformLocation | null;
    rippleProgress: WebGLUniformLocation | null;
  };

  constructor(canvas: HTMLCanvasElement, artwork: BuiltArtwork) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('Tu navegador no soporta WebGL2, necesario para el motor de Paint Boost.');
    }
    this.gl = gl;

    this.paperProgram = createProgram(gl, SHARED_VERTEX_SHADER, PAPER_FRAGMENT_SHADER);
    this.layerProgram = createProgram(gl, SHARED_VERTEX_SHADER, LAYER_FRAGMENT_SHADER);
    this.effectsProgram = createProgram(gl, SHARED_VERTEX_SHADER, OVERLAY_EFFECTS_FRAGMENT_SHADER);

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('No se pudo crear VAO WebGL2.');
    this.vao = vao;

    this.paperUniforms = {
      viewport: gl.getUniformLocation(this.paperProgram, 'uViewport'),
      artworkAspect: gl.getUniformLocation(this.paperProgram, 'uArtworkAspect'),
      camera: gl.getUniformLocation(this.paperProgram, 'uCamera'),
      exportMode: gl.getUniformLocation(this.paperProgram, 'uExportMode'),
      deskColor: gl.getUniformLocation(this.paperProgram, 'uDeskColor'),
      paperColor: gl.getUniformLocation(this.paperProgram, 'uPaperColor'),
    };

    this.layerUniforms = {
      viewport: gl.getUniformLocation(this.layerProgram, 'uViewport'),
      artworkAspect: gl.getUniformLocation(this.layerProgram, 'uArtworkAspect'),
      camera: gl.getUniformLocation(this.layerProgram, 'uCamera'),
      pointerUv: gl.getUniformLocation(this.layerProgram, 'uPointerUv'),
      parallaxOffset: gl.getUniformLocation(this.layerProgram, 'uParallaxOffset'),
      time: gl.getUniformLocation(this.layerProgram, 'uTime'),
      reducedMotion: gl.getUniformLocation(this.layerProgram, 'uReducedMotion'),
      layerMode: gl.getUniformLocation(this.layerProgram, 'uLayerMode'),
      layerIndex: gl.getUniformLocation(this.layerProgram, 'uLayerIndex'),
      paperColor: gl.getUniformLocation(this.layerProgram, 'uPaperColor'),
      lineColor: gl.getUniformLocation(this.layerProgram, 'uLineColor'),
      atmTint: gl.getUniformLocation(this.layerProgram, 'uAtmTint'),
      atmParams: gl.getUniformLocation(this.layerProgram, 'uAtmParams'),
      brumaActive: gl.getUniformLocation(this.layerProgram, 'uBrumaActive'),
      brumaRadius: gl.getUniformLocation(this.layerProgram, 'uBrumaRadius'),
      idMap: gl.getUniformLocation(this.layerProgram, 'uIdMap'),
      linesTex: gl.getUniformLocation(this.layerProgram, 'uLinesTex'),
      regionState: gl.getUniformLocation(this.layerProgram, 'uRegionState'),
      accentColors: gl.getUniformLocation(this.layerProgram, 'uAccentColors'),
    };

    this.effectsUniforms = {
      viewport: gl.getUniformLocation(this.effectsProgram, 'uViewport'),
      artworkAspect: gl.getUniformLocation(this.effectsProgram, 'uArtworkAspect'),
      camera: gl.getUniformLocation(this.effectsProgram, 'uCamera'),
      pointerUv: gl.getUniformLocation(this.effectsProgram, 'uPointerUv'),
      time: gl.getUniformLocation(this.effectsProgram, 'uTime'),
      reducedMotion: gl.getUniformLocation(this.effectsProgram, 'uReducedMotion'),
      paperColor: gl.getUniformLocation(this.effectsProgram, 'uPaperColor'),
      brumaActive: gl.getUniformLocation(this.effectsProgram, 'uBrumaActive'),
      brumaRadius: gl.getUniformLocation(this.effectsProgram, 'uBrumaRadius'),
      rippleActive: gl.getUniformLocation(this.effectsProgram, 'uRippleActive'),
      rippleOrigin: gl.getUniformLocation(this.effectsProgram, 'uRippleOrigin'),
      rippleProgress: gl.getUniformLocation(this.effectsProgram, 'uRippleProgress'),
    };

    this.stateData = new Float32Array(STATE_TEX_WIDTH * STATE_TEX_HEIGHT * 4);
    const stateTex = gl.createTexture();
    if (!stateTex) throw new Error('No se pudo crear textura uRegionState.');
    this.stateTex = stateTex;
    gl.bindTexture(gl.TEXTURE_2D, this.stateTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA32F,
      STATE_TEX_WIDTH,
      STATE_TEX_HEIGHT,
      0,
      gl.RGBA,
      gl.FLOAT,
      this.stateData,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.useProgram(this.layerProgram);
    gl.uniform1i(this.layerUniforms.idMap, 0);
    gl.uniform1i(this.layerUniforms.linesTex, 1);
    gl.uniform1i(this.layerUniforms.regionState, 2);

    this.loadArtwork(artwork);
  }

  loadArtwork(artwork: BuiltArtwork): void {
    const gl = this.gl;
    this.clearLayerTextures();

    this.artworkAspect = artwork.aspectRatio;
    this.stateData.fill(0);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTex);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      STATE_TEX_WIDTH,
      STATE_TEX_HEIGHT,
      gl.RGBA,
      gl.FLOAT,
      this.stateData,
    );

    const accentArray = new Float32Array(8 * 3);
    for (const mat of artwork.palette) {
      const idx = Math.min(7, Math.max(0, mat.shaderType)) * 3;
      accentArray[idx] = mat.accentRgb[0];
      accentArray[idx + 1] = mat.accentRgb[1];
      accentArray[idx + 2] = mat.accentRgb[2];
    }

    gl.useProgram(this.layerProgram);
    gl.uniform1f(this.layerUniforms.artworkAspect, artwork.aspectRatio);
    gl.uniform3fv(this.layerUniforms.accentColors, accentArray);

    for (const layer of artwork.layers) {
      const idMapTex = gl.createTexture();
      if (!idMapTex) throw new Error(`No se pudo crear textura ID-Map para capa ${layer.index}.`);
      gl.bindTexture(gl.TEXTURE_2D, idMapTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        artwork.width,
        artwork.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        layer.idTextureData,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const linesTex = gl.createTexture();
      if (!linesTex) throw new Error(`No se pudo crear textura de líneas para capa ${layer.index}.`);
      gl.bindTexture(gl.TEXTURE_2D, linesTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer.linesCanvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      this.layerTextures.push({
        index: layer.index,
        parallax: layer.parallax,
        idMapTex,
        linesTex,
      });
    }
  }

  private clearLayerTextures(): void {
    const gl = this.gl;
    for (const tex of this.layerTextures) {
      gl.deleteTexture(tex.idMapTex);
      gl.deleteTexture(tex.linesTex);
    }
    this.layerTextures.length = 0;
  }

  resize(width: number, height: number): void {
    this.cssWidth = Math.max(1, width);
    this.cssHeight = Math.max(1, height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.round(this.cssWidth * this.dpr);
    const targetH = Math.round(this.cssHeight * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.gl.viewport(0, 0, targetW, targetH);
  }

  private syncStateTexture(state: PaintState, nowMs: number): void {
    const gl = this.gl;
    if (!state.hasActiveAnimations(nowMs)) return;
    state.writeStateTexture(this.stateData, STATE_TEX_WIDTH, nowMs);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTex);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      STATE_TEX_WIDTH,
      STATE_TEX_HEIGHT,
      gl.RGBA,
      gl.FLOAT,
      this.stateData,
    );
  }

  render(
    state: PaintState,
    camera: Camera2D,
    pointerUv: readonly [number, number],
    pointerNorm: readonly [number, number],
    timeSec: number,
    nowMs: number,
    ripple?: RippleState,
  ): void {
    const gl = this.gl;
    this.syncStateTexture(state, nowMs);

    const atm = getAtmosphere(state.atmosphere);
    const isBruma =
      state.gameMode === 'bruma' && !state.isCompleted && !state.timelapseActive;

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);

    // 1. Pase base: escritorio y papel artesanal con atmósfera activa.
    gl.useProgram(this.paperProgram);
    gl.uniform2f(this.paperUniforms.viewport, this.cssWidth, this.cssHeight);
    gl.uniform1f(this.paperUniforms.artworkAspect, this.artworkAspect);
    gl.uniform3f(this.paperUniforms.camera, camera.state.x, camera.state.y, camera.state.zoom);
    gl.uniform1f(this.paperUniforms.exportMode, 0.0);
    gl.uniform3f(this.paperUniforms.deskColor, atm.deskRgb[0], atm.deskRgb[1], atm.deskRgb[2]);
    gl.uniform3f(this.paperUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Pases de capa 1..5 con blending alfa, atmósfera y parallax.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.layerProgram);
    gl.uniform2f(this.layerUniforms.viewport, this.cssWidth, this.cssHeight);
    gl.uniform3f(this.layerUniforms.camera, camera.state.x, camera.state.y, camera.state.zoom);
    gl.uniform2f(this.layerUniforms.pointerUv, pointerUv[0], pointerUv[1]);
    gl.uniform1f(this.layerUniforms.time, timeSec);
    gl.uniform1f(this.layerUniforms.reducedMotion, state.reducedMotion ? 1.0 : 0.0);
    gl.uniform3f(this.layerUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
    gl.uniform3f(this.layerUniforms.lineColor, atm.lineRgb[0], atm.lineRgb[1], atm.lineRgb[2]);
    gl.uniform3f(this.layerUniforms.atmTint, atm.tintRgb[0], atm.tintRgb[1], atm.tintRgb[2]);
    gl.uniform4f(
      this.layerUniforms.atmParams,
      atm.params[0],
      atm.params[1],
      atm.params[2],
      atm.params[3],
    );
    gl.uniform1f(this.layerUniforms.brumaActive, isBruma ? 1.0 : 0.0);
    gl.uniform1f(this.layerUniforms.brumaRadius, BRUMA_RADIUS);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTex);

    const disableParallax = state.reducedMotion || state.timelapseActive;
    const isLayered = state.isLayeredMode;

    for (const layerTex of this.layerTextures) {
      const [px, py] = computeLayerParallax(
        pointerNorm[0],
        pointerNorm[1],
        layerTex.parallax,
        disableParallax,
      );
      const isFuture =
        isLayered &&
        !state.timelapseActive &&
        !state.isCompleted &&
        layerTex.index > state.activeLayer;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, layerTex.idMapTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, layerTex.linesTex);

      gl.uniform2f(this.layerUniforms.parallaxOffset, px, py);
      gl.uniform1i(this.layerUniforms.layerMode, isFuture ? 1 : 0);
      gl.uniform1i(this.layerUniforms.layerIndex, layerTex.index);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 3. Pase opcional de efectos (neblina de Bruma y/o onda de Gota de Resonancia).
    const rippleActive = Boolean(ripple?.active);
    if (isBruma || rippleActive) {
      gl.useProgram(this.effectsProgram);
      gl.uniform2f(this.effectsUniforms.viewport, this.cssWidth, this.cssHeight);
      gl.uniform1f(this.effectsUniforms.artworkAspect, this.artworkAspect);
      gl.uniform3f(this.effectsUniforms.camera, camera.state.x, camera.state.y, camera.state.zoom);
      gl.uniform2f(this.effectsUniforms.pointerUv, pointerUv[0], pointerUv[1]);
      gl.uniform1f(this.effectsUniforms.time, timeSec);
      gl.uniform1f(this.effectsUniforms.reducedMotion, state.reducedMotion ? 1.0 : 0.0);
      gl.uniform3f(this.effectsUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
      gl.uniform1f(this.effectsUniforms.brumaActive, isBruma ? 1.0 : 0.0);
      gl.uniform1f(this.effectsUniforms.brumaRadius, BRUMA_RADIUS);
      gl.uniform1f(this.effectsUniforms.rippleActive, rippleActive ? 1.0 : 0.0);
      gl.uniform2f(this.effectsUniforms.rippleOrigin, ripple?.u ?? 0.5, ripple?.v ?? 0.5);
      gl.uniform1f(this.effectsUniforms.rippleProgress, ripple?.progress ?? 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.disable(gl.BLEND);
  }

  /**
   * Exporta la obra limpia (resolución nativa) respetando la atmósfera activa de Horas del Sol.
   */
  exportPostcardBlob(state: PaintState, timeSec: number, nowMs: number): Promise<Blob> {
    const gl = this.gl;
    const width = state.artwork.width;
    const height = state.artwork.height;
    const atm = getAtmosphere(state.atmosphere);

    state.markDirty();
    this.syncStateTexture(state, nowMs);

    const fboTex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!fboTex || !fbo) {
      if (fboTex) gl.deleteTexture(fboTex);
      if (fbo) gl.deleteFramebuffer(fbo);
      return Promise.reject(new Error('No se pudo crear framebuffer para exportar postal.'));
    }

    const pixels = new Uint8Array(width * height * 4);

    try {
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error('El framebuffer de exportación no está completo.');
      }

      gl.viewport(0, 0, width, height);
      gl.bindVertexArray(this.vao);
      gl.disable(gl.BLEND);

      gl.useProgram(this.paperProgram);
      gl.uniform2f(this.paperUniforms.viewport, width, height);
      gl.uniform1f(this.paperUniforms.artworkAspect, this.artworkAspect);
      gl.uniform3f(this.paperUniforms.camera, 0.5, 0.5, height);
      gl.uniform1f(this.paperUniforms.exportMode, 1.0);
      gl.uniform3f(this.paperUniforms.deskColor, atm.deskRgb[0], atm.deskRgb[1], atm.deskRgb[2]);
      gl.uniform3f(this.paperUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.layerProgram);
      gl.uniform2f(this.layerUniforms.viewport, width, height);
      gl.uniform3f(this.layerUniforms.camera, 0.5, 0.5, height);
      gl.uniform2f(this.layerUniforms.pointerUv, 0.52, 0.36);
      gl.uniform2f(this.layerUniforms.parallaxOffset, 0.0, 0.0);
      gl.uniform1f(this.layerUniforms.time, timeSec);
      gl.uniform1f(this.layerUniforms.reducedMotion, 1.0);
      gl.uniform1i(this.layerUniforms.layerMode, 0);
      gl.uniform3f(this.layerUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
      gl.uniform3f(this.layerUniforms.lineColor, atm.lineRgb[0], atm.lineRgb[1], atm.lineRgb[2]);
      gl.uniform3f(this.layerUniforms.atmTint, atm.tintRgb[0], atm.tintRgb[1], atm.tintRgb[2]);
      gl.uniform4f(
        this.layerUniforms.atmParams,
        atm.params[0],
        atm.params[1],
        atm.params[2],
        atm.params[3],
      );
      gl.uniform1f(this.layerUniforms.brumaActive, 0.0);
      gl.uniform1f(this.layerUniforms.brumaRadius, BRUMA_RADIUS);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.stateTex);

      for (const layerTex of this.layerTextures) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, layerTex.idMapTex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, layerTex.linesTex);
        gl.uniform1i(this.layerUniforms.layerIndex, layerTex.index);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.disable(gl.BLEND);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(fboTex);
      gl.viewport(
        0,
        0,
        Math.round(this.cssWidth * this.dpr),
        Math.round(this.cssHeight * this.dpr),
      );
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      return Promise.reject(new Error('No se pudo crear Canvas2D para codificar PNG.'));
    }

    const imageData = ctx.createImageData(width, height);
    const dst = imageData.data;
    const rowBytes = width * 4;
    for (let y = 0; y < height; y++) {
      const srcOffset = (height - 1 - y) * rowBytes;
      const dstOffset = y * rowBytes;
      dst.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
    }
    ctx.putImageData(imageData, 0, 0);

    ctx.save();
    ctx.font = 'italic 500 22px ui-serif, Georgia, Cambria, serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = atm.uiTheme === 'dark' ? 'rgba(246, 236, 212, 0.78)' : 'rgba(37, 48, 61, 0.54)';
    ctx.fillText(`${state.artwork.title} · ${atm.shortName} · Paint Boost`, width - 30, height - 22);
    ctx.restore();

    return new Promise((resolve, reject) => {
      exportCanvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('No se pudo generar el archivo PNG de la postal.'));
        }
      }, 'image/png');
    });
  }

  dispose(): void {
    const gl = this.gl;
    this.clearLayerTextures();
    gl.deleteTexture(this.stateTex);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.paperProgram);
    gl.deleteProgram(this.layerProgram);
    gl.deleteProgram(this.effectsProgram);
  }
}
