"use strict";

/** Small WebGL2 helpers and the text atlas. */

function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));

  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, u: uniforms };
}

function createBuffer(gl, data, target = gl.ARRAY_BUFFER) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buffer;
}

/** A horizontal strip of quads, used to bend a sentence along a surface. */
function createQuadStrip(gl, segments) {
  const vertices = [];
  for (let i = 0; i <= segments; i++) vertices.push(i / segments, -0.5, i / segments, 0.5);
  return createBuffer(gl, new Float32Array(vertices));
}

/** Vertex array: a shared strip (location 0) plus per-instance attributes (1…n). */
function createInstances(gl, stripBuffer, data, sizes) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, stripBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const buffer = createBuffer(gl, new Float32Array(data));
  const stride = sizes.reduce((a, b) => a + b, 0);
  let offset = 0;
  sizes.forEach((size, i) => {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(i + 1, 1);
    offset += size;
  });
  gl.bindVertexArray(null);

  const dispose = () => {
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(buffer);
  };
  return { vao, count: data.length / stride, dispose };
}

function createRenderTarget(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

  const dispose = () => {
    gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
  };
  return { texture, framebuffer, width, height, dispose };
}

/**
 * Draws every sentence once into one texture.
 * Returns the texture and, per sentence, [u, v, width, height, aspect].
 */
function createTextAtlas(gl, sentences) {
  const SIZE = 2048, COLUMNS = 4, CELL = SIZE / COLUMNS, ROW = 68;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";

  const rects = sentences.map((text, i) => {
    let size = 44;
    const applyFont = () => (ctx.font = `600 ${size}px 'Cormorant Garamond', 'Noto Serif', Georgia, serif`);
    applyFont();
    while (ctx.measureText(text).width > CELL - 16 && size > 18) {
      size -= 2;
      applyFont();
    }
    const width = Math.ceil(ctx.measureText(text).width) + 8;
    const x = (i % COLUMNS) * CELL + 4;
    const y = Math.floor(i / COLUMNS) * ROW;
    ctx.fillText(text, x + 4, y + ROW / 2);
    return [x / SIZE, y / SIZE, width / SIZE, ROW / SIZE, width / ROW];
  });

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const anisotropy = gl.getExtension("EXT_texture_filter_anisotropic");
  if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  return { texture, rects };
}
