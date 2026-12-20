import type { PaintState } from '../core/state';
import type { BuiltArtwork } from '../core/types';
import { getAtmosphere } from '../materials/atmospheres';
import {
  OVERLAY_EFFECTS_FRAGMENT_SHADER,
  PAINT_FRAGMENT_SHADER,
  SHARED_VERTEX_SHADER,
} from '../materials/shaders';
import type { RippleState } from '../modes/flujoMode';
import type { Camera2D } from './camera';

const STATE_TEX_WIDTH = 2048;
const STATE_TEX_HEIGHT = 3;
const BRUMA_RADIUS = 0.2;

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
  private readonly paintProgram: WebGLProgram;
  private readonly effectsProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly stateTex: WebGLTexture;
  private readonly stateData: Float32Array;

  private artTex: WebGLTexture | null = null;
  private idMapTex: WebGLTexture | null = null;
  private linesTex: WebGLTexture | null = null;

  private artworkAspect = 1.5;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;

  private readonly paintUniforms: {
    viewport: WebGLUniformLocation | null;
    artworkAspect: WebGLUniformLocation | null;
    camera: WebGLUniformLocation | null;
    pointerUv: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    reducedMotion: WebGLUniformLocation | null;
    exportMode: WebGLUniformLocation | null;
    deskColor: WebGLUniformLocation | null;
    paperColor: WebGLUniformLocation | null;
    lineColor: WebGLUniformLocation | null;
    atmTint: WebGLUniformLocation | null;
    atmParams: WebGLUniformLocation | null;
    brumaActive: WebGLUniformLocation | null;
    brumaRadius: WebGLUniformLocation | null;
    artTex: WebGLUniformLocation | null;
    idMap: WebGLUniformLocation | null;
    linesTex: WebGLUniformLocation | null;
    regionState: WebGLUniformLocation | null;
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
    const maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    if (!Number.isFinite(maxTexSize) || maxTexSize < STATE_TEX_WIDTH) {
      throw new Error(
        `Tu GPU o navegador no cumple el tamaño mínimo de textura WebGL2 (${STATE_TEX_WIDTH}px).`,
      );
    }
    this.gl = gl;

    this.paintProgram = createProgram(gl, SHARED_VERTEX_SHADER, PAINT_FRAGMENT_SHADER);
    this.effectsProgram = createProgram(gl, SHARED_VERTEX_SHADER, OVERLAY_EFFECTS_FRAGMENT_SHADER);

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('No se pudo crear VAO WebGL2.');
    this.vao = vao;

    this.paintUniforms = {
      viewport: gl.getUniformLocation(this.paintProgram, 'uViewport'),
      artworkAspect: gl.getUniformLocation(this.paintProgram, 'uArtworkAspect'),
      camera: gl.getUniformLocation(this.paintProgram, 'uCamera'),
      pointerUv: gl.getUniformLocation(this.paintProgram, 'uPointerUv'),
      time: gl.getUniformLocation(this.paintProgram, 'uTime'),
      reducedMotion: gl.getUniformLocation(this.paintProgram, 'uReducedMotion'),
      exportMode: gl.getUniformLocation(this.paintProgram, 'uExportMode'),
      deskColor: gl.getUniformLocation(this.paintProgram, 'uDeskColor'),
      paperColor: gl.getUniformLocation(this.paintProgram, 'uPaperColor'),
      lineColor: gl.getUniformLocation(this.paintProgram, 'uLineColor'),
      atmTint: gl.getUniformLocation(this.paintProgram, 'uAtmTint'),
      atmParams: gl.getUniformLocation(this.paintProgram, 'uAtmParams'),
      brumaActive: gl.getUniformLocation(this.paintProgram, 'uBrumaActive'),
      brumaRadius: gl.getUniformLocation(this.paintProgram, 'uBrumaRadius'),
      artTex: gl.getUniformLocation(this.paintProgram, 'uArtTex'),
      idMap: gl.getUniformLocation(this.paintProgram, 'uIdMap'),
      linesTex: gl.getUniformLocation(this.paintProgram, 'uLinesTex'),
      regionState: gl.getUniformLocation(this.paintProgram, 'uRegionState'),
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

    gl.useProgram(this.paintProgram);
    gl.uniform1i(this.paintUniforms.artTex, 0);
    gl.uniform1i(this.paintUniforms.idMap, 1);
    gl.uniform1i(this.paintUniforms.linesTex, 2);
    gl.uniform1i(this.paintUniforms.regionState, 3);

    this.loadArtwork(artwork);
  }

  private clearArtworkTextures(): void {
    const gl = this.gl;
    if (this.artTex) {
      gl.deleteTexture(this.artTex);
      this.artTex = null;
    }
    if (this.idMapTex) {
      gl.deleteTexture(this.idMapTex);
      this.idMapTex = null;
    }
    if (this.linesTex) {
      gl.deleteTexture(this.linesTex);
      this.linesTex = null;
    }
  }

  loadArtwork(artwork: BuiltArtwork): void {
    const gl = this.gl;
    this.clearArtworkTextures();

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

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    // Pintura realista original (LINEAR para nitidez en zoom).
    const artTex = gl.createTexture();
    if (!artTex) throw new Error('No se pudo crear textura uArtTex.');
    gl.bindTexture(gl.TEXTURE_2D, artTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, artwork.artImage);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.artTex = artTex;

    // ID-Map sin pérdida (NEAREST obligatorio).
    const idMapTex = gl.createTexture();
    if (!idMapTex) throw new Error('No se pudo crear textura uIdMap.');
    gl.bindTexture(gl.TEXTURE_2D, idMapTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      artwork.width,
      artwork.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      artwork.idTextureData,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.idMapTex = idMapTex;

    // Contornos blancos anti-aliased sobre alfa.
    const linesTex = gl.createTexture();
    if (!linesTex) throw new Error('No se pudo crear textura uLinesTex.');
    gl.bindTexture(gl.TEXTURE_2D, linesTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, artwork.linesImage);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.linesTex = linesTex;

    gl.useProgram(this.paintProgram);
    gl.uniform1f(this.paintUniforms.artworkAspect, artwork.aspectRatio);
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
    timeSec: number,
    nowMs: number,
    ripple?: RippleState,
  ): void {
    const gl = this.gl;
    if (!this.artTex || !this.idMapTex || !this.linesTex) return;

    this.syncStateTexture(state, nowMs);
    const atm = getAtmosphere(state.atmosphere);
    const isBruma = state.gameMode === 'bruma' && !state.isCompleted && !state.timelapseActive;

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);

    gl.useProgram(this.paintProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.artTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.idMapTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.linesTex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTex);

    gl.uniform2f(this.paintUniforms.viewport, this.cssWidth, this.cssHeight);
    gl.uniform1f(this.paintUniforms.artworkAspect, this.artworkAspect);
    gl.uniform3f(this.paintUniforms.camera, camera.state.x, camera.state.y, camera.state.zoom);
    gl.uniform2f(this.paintUniforms.pointerUv, pointerUv[0], pointerUv[1]);
    gl.uniform1f(this.paintUniforms.time, timeSec);
    gl.uniform1f(this.paintUniforms.reducedMotion, state.reducedMotion ? 1.0 : 0.0);
    gl.uniform1f(this.paintUniforms.exportMode, 0.0);
    gl.uniform3f(this.paintUniforms.deskColor, atm.deskRgb[0], atm.deskRgb[1], atm.deskRgb[2]);
    gl.uniform3f(this.paintUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
    gl.uniform3f(this.paintUniforms.lineColor, atm.lineRgb[0], atm.lineRgb[1], atm.lineRgb[2]);
    gl.uniform3f(this.paintUniforms.atmTint, atm.tintRgb[0], atm.tintRgb[1], atm.tintRgb[2]);
    gl.uniform4f(
      this.paintUniforms.atmParams,
      atm.params[0],
      atm.params[1],
      atm.params[2],
      atm.params[3],
    );
    gl.uniform1f(this.paintUniforms.brumaActive, isBruma ? 1.0 : 0.0);
    gl.uniform1f(this.paintUniforms.brumaRadius, BRUMA_RADIUS);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pase opcional de efectos (neblina de Bruma / onda de Gota de Resonancia).
    const rippleActive = Boolean(ripple?.active);
    if (isBruma || rippleActive) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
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
      gl.disable(gl.BLEND);
    }
  }

  exportPostcardBlob(state: PaintState, timeSec: number, nowMs: number): Promise<Blob> {
    const gl = this.gl;
    if (!this.artTex || !this.idMapTex || !this.linesTex) {
      return Promise.reject(new Error('La obra aún no está lista para exportar.'));
    }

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

      gl.useProgram(this.paintProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.artTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.idMapTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.linesTex);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.stateTex);

      gl.uniform2f(this.paintUniforms.viewport, width, height);
      gl.uniform1f(this.paintUniforms.artworkAspect, this.artworkAspect);
      gl.uniform3f(this.paintUniforms.camera, 0.5, 0.5, height);
      gl.uniform2f(this.paintUniforms.pointerUv, 0.52, 0.36);
      gl.uniform1f(this.paintUniforms.time, timeSec);
      gl.uniform1f(this.paintUniforms.reducedMotion, 1.0);
      gl.uniform1f(this.paintUniforms.exportMode, 1.0);
      gl.uniform3f(this.paintUniforms.deskColor, atm.deskRgb[0], atm.deskRgb[1], atm.deskRgb[2]);
      gl.uniform3f(this.paintUniforms.paperColor, atm.paperRgb[0], atm.paperRgb[1], atm.paperRgb[2]);
      gl.uniform3f(this.paintUniforms.lineColor, atm.lineRgb[0], atm.lineRgb[1], atm.lineRgb[2]);
      gl.uniform3f(this.paintUniforms.atmTint, atm.tintRgb[0], atm.tintRgb[1], atm.tintRgb[2]);
      gl.uniform4f(
        this.paintUniforms.atmParams,
        atm.params[0],
        atm.params[1],
        atm.params[2],
        atm.params[3],
      );
      gl.uniform1f(this.paintUniforms.brumaActive, 0.0);
      gl.uniform1f(this.paintUniforms.brumaRadius, BRUMA_RADIUS);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    ctx.font = 'italic 500 20px ui-serif, Georgia, Cambria, serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = atm.uiTheme === 'dark' ? 'rgba(246, 236, 212, 0.85)' : 'rgba(255, 252, 245, 0.9)';
    ctx.shadowColor = 'rgba(20, 26, 36, 0.45)';
    ctx.shadowBlur = 8;
    ctx.fillText(`${state.artwork.title} · ${atm.shortName} · Paint Boost`, width - 26, height - 18);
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
    this.clearArtworkTextures();
    gl.deleteTexture(this.stateTex);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.paintProgram);
    gl.deleteProgram(this.effectsProgram);
  }
}
