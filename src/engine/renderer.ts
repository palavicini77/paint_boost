import type { BuiltArtwork } from '../core/types';
import type { PaintState } from '../core/state';
import { PAINT_FRAGMENT_SHADER, PAINT_VERTEX_SHADER } from '../materials/shaders';
import type { Camera2D } from './camera';

const STATE_TEX_WIDTH = 512;
const STATE_TEX_HEIGHT = 2;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('No se pudo crear el shader WebGL2.');
  }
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
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;

  private readonly idMapTex: WebGLTexture;
  private readonly linesTex: WebGLTexture;
  private readonly stateTex: WebGLTexture;
  private readonly stateData: Float32Array;

  private readonly uniforms: {
    viewport: WebGLUniformLocation | null;
    artworkAspect: WebGLUniformLocation | null;
    camera: WebGLUniformLocation | null;
    pointerUv: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    reducedMotion: WebGLUniformLocation | null;
    idMap: WebGLUniformLocation | null;
    linesTex: WebGLUniformLocation | null;
    regionState: WebGLUniformLocation | null;
    accentColors: WebGLUniformLocation | null;
  };

  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;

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

    this.program = createProgram(gl, PAINT_VERTEX_SHADER, PAINT_FRAGMENT_SHADER);
    const vao = gl.createVertexArray();
    if (!vao) {
      throw new Error('No se pudo crear VAO WebGL2.');
    }
    this.vao = vao;

    this.uniforms = {
      viewport: gl.getUniformLocation(this.program, 'uViewport'),
      artworkAspect: gl.getUniformLocation(this.program, 'uArtworkAspect'),
      camera: gl.getUniformLocation(this.program, 'uCamera'),
      pointerUv: gl.getUniformLocation(this.program, 'uPointerUv'),
      time: gl.getUniformLocation(this.program, 'uTime'),
      reducedMotion: gl.getUniformLocation(this.program, 'uReducedMotion'),
      idMap: gl.getUniformLocation(this.program, 'uIdMap'),
      linesTex: gl.getUniformLocation(this.program, 'uLinesTex'),
      regionState: gl.getUniformLocation(this.program, 'uRegionState'),
      accentColors: gl.getUniformLocation(this.program, 'uAccentColors'),
    };

    // Subir uIdMap (RGBA8, NEAREST obligatorio para evitar mezcla de IDs).
    const idMapTex = gl.createTexture();
    if (!idMapTex) throw new Error('No se pudo crear textura uIdMap.');
    this.idMapTex = idMapTex;
    gl.bindTexture(gl.TEXTURE_2D, this.idMapTex);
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
      artwork.idTextureData,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Subir uLinesTex (RGBA8, LINEAR para trazos suaves en zoom).
    const linesTex = gl.createTexture();
    if (!linesTex) throw new Error('No se pudo crear textura uLinesTex.');
    this.linesTex = linesTex;
    gl.bindTexture(gl.TEXTURE_2D, this.linesTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, artwork.linesCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Crear uRegionState (RGBA32F con NEAREST — soportado en WebGL2 core).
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

    // Subir colores de acento por shaderType (0..7).
    const accentArray = new Float32Array(8 * 3);
    for (const mat of artwork.palette) {
      const idx = Math.min(7, Math.max(0, mat.shaderType)) * 3;
      accentArray[idx] = mat.accentRgb[0];
      accentArray[idx + 1] = mat.accentRgb[1];
      accentArray[idx + 2] = mat.accentRgb[2];
    }

    gl.useProgram(this.program);
    gl.uniform1i(this.uniforms.idMap, 0);
    gl.uniform1i(this.uniforms.linesTex, 1);
    gl.uniform1i(this.uniforms.regionState, 2);
    gl.uniform1f(this.uniforms.artworkAspect, artwork.aspectRatio);
    gl.uniform3fv(this.uniforms.accentColors, accentArray);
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

  render(
    state: PaintState,
    camera: Camera2D,
    pointerUv: readonly [number, number],
    timeSec: number,
    nowMs: number,
  ): void {
    const gl = this.gl;

    if (state.hasActiveAnimations(nowMs)) {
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

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.idMapTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.linesTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTex);

    gl.uniform2f(this.uniforms.viewport, this.cssWidth, this.cssHeight);
    gl.uniform3f(this.uniforms.camera, camera.state.x, camera.state.y, camera.state.zoom);
    gl.uniform2f(this.uniforms.pointerUv, pointerUv[0], pointerUv[1]);
    gl.uniform1f(this.uniforms.time, timeSec);
    gl.uniform1f(this.uniforms.reducedMotion, state.reducedMotion ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
