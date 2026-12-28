import type { River } from './river';

type Surface = HTMLCanvasElement | OffscreenCanvas;
export type Painter = (size: number) => void;

const VERTEX = `#version 300 es
in vec2 place; in vec3 color; out vec3 enamel;
void main() { enamel = color; gl_Position = vec4(place.x / 600., -place.y / 600., 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision mediump float; in vec3 enamel; out vec4 pixel;
void main() { pixel = vec4(enamel, 1.); }`;

/** Draw all pieces in one call on the graphics card, or one by one where there is none. */
export function createPainter(canvas: Surface, river: River): Painter {
  const options = { antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' };
  const gl = canvas.getContext('webgl2', options) as WebGL2RenderingContext | null;
  return gl ? paintWithGl(canvas, gl, river) : paintPieces(canvas, river);
}

function resize(canvas: Surface, size: number) {
  if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
}

function paintWithGl(canvas: Surface, gl: WebGL2RenderingContext, river: River): Painter {
  const count = river.corners.length / 2;
  const colors = new Uint8ClampedArray(count * 4);
  let places: WebGLBuffer, paints: WebGLBuffer, triangles = 0;

  const prepare = () => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    const indices: number[] = [];
    for (const { first, count } of river.tiles) {
      for (let i = 2; i < count; i++) indices.push(first, first + i - 1, first + i);
    }
    triangles = indices.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(indices), gl.STATIC_DRAW);
    const attribute = (name: string, size: number, type: number, stride: number, bytes: number) => {
      const buffer = gl.createBuffer()!;
      const location = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type, type === gl.UNSIGNED_BYTE, stride, 0);
      return buffer;
    };
    places = attribute('place', 2, gl.FLOAT, 0, count * 8);
    paints = attribute('color', 3, gl.UNSIGNED_BYTE, 4, count * 4);
    gl.clearColor(0, 0, 0, 0);
  };
  prepare();
  // The browser may take the graphics card away from a page in the background.
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', prepare);

  return size => {
    if (gl.isContextLost()) return;
    resize(canvas, size);
    river.tiles.forEach(({ first, count }, tile) => {
      for (let i = first; i < first + count; i++) {
        for (let c = 0; c < 3; c++) colors[i * 4 + c] = river.colors[tile * 3 + c] * river.bevel[i];
      }
    });
    gl.viewport(0, 0, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, places);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, river.corners);
    gl.bindBuffer(gl.ARRAY_BUFFER, paints);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, colors);
    gl.drawElements(gl.TRIANGLES, triangles, gl.UNSIGNED_SHORT, 0);
  };
}

function paintPieces(canvas: Surface, river: River): Painter {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  return size => {
    resize(canvas, size);
    ctx.setTransform(size / 1200, 0, 0, size / 1200, size / 2, size / 2);
    ctx.clearRect(-600, -600, 1200, 1200);
    const { corners, colors } = river;
    river.tiles.forEach(({ first, count }, tile) => {
      ctx.beginPath();
      for (let i = first; i < first + count; i++) ctx.lineTo(corners[i * 2], corners[i * 2 + 1]);
      ctx.fillStyle = `rgb(${colors[tile * 3]},${colors[tile * 3 + 1]},${colors[tile * 3 + 2]})`;
      ctx.fill();
    });
  };
}
